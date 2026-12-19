package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"math/rand"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

var base = func() string {
	if v := os.Getenv("BFF_BASE"); v != "" {
		return v
	}
	return "http://localhost:3000"
}()

var transport = &http.Transport{
	DialContext: (&net.Dialer{
		Timeout:   800 * time.Millisecond,
		KeepAlive: 30 * time.Second,
	}).DialContext,
	MaxIdleConns:          100,
	MaxIdleConnsPerHost:   20,
	MaxConnsPerHost:       40,
	IdleConnTimeout:       90 * time.Second,
	TLSHandshakeTimeout:   2 * time.Second,
	ResponseHeaderTimeout: 1500 * time.Millisecond,
	ExpectContinueTimeout: 1 * time.Second,
	ForceAttemptHTTP2:     true,
}

var client = &http.Client{
	Timeout:   3 * time.Second,
	Transport: transport,
}

var logger = func() *slog.Logger {
	_ = os.MkdirAll("logs", 0o755)
	f, err := os.OpenFile("logs/app.log", os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		panic(err)
	}
	return slog.New(slog.NewJSONHandler(f, nil))
}()

type Overview struct {
	DocID      string `json:"docId"`
	Title      string `json:"title"`
	BlockCount int    `json:"blockCount"`
	UpdatedAt  string `json:"updatedAt"`
}

type RecentItem struct {
	ID        string `json:"id"`
	Title     string `json:"title"`
	UpdatedAt string `json:"updatedAt"`
}

type Recent struct {
	Total int          `json:"total"`
	Items []RecentItem `json:"items"`
}

type overviewRes struct {
	v   *Overview
	err error
}

type recentRes struct {
	v   *Recent
	err error
}

type bucket struct {
	tokens float64
	last   time.Time
}

var (
	mu      sync.Mutex
	buckets = map[string]*bucket{}
	rate    = 0.5
	burst   = 30.0
)

func writeErr(w http.ResponseWriter, status int, code int, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(map[string]any{
		"code":    code,
		"message": msg,
	})
}

func getJSON(ctx context.Context, url string, out interface{}) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("%s status %d", url, resp.StatusCode)
	}
	return json.NewDecoder(resp.Body).Decode(out)
}

func clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func allow(key string) bool {
	mu.Lock()
	defer mu.Unlock()

	now := time.Now()
	b, ok := buckets[key]
	if !ok {
		b = &bucket{tokens: burst, last: now}
		buckets[key] = b
	}

	b.tokens = math.Min(burst, b.tokens+now.Sub(b.last).Seconds()*rate)
	b.last = now

	if b.tokens < 1 {
		return false
	}
	b.tokens--
	return true
}

func withAuth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")

		if token == "" {
			writeErr(w, 401, 10001, "未登录")
			return
		}

		tk, err := jwt.Parse(token, func(t *jwt.Token) (any, error) {
			if t.Method != jwt.SigningMethodHS256 {
				return nil, fmt.Errorf("不支持的签名算法 %v", t.Method)
			}
			return []byte(os.Getenv("JWT_SECRET")), nil
		})

		if err != nil {
			if errors.Is(err, jwt.ErrTokenExpired) {
				writeErr(w, 401, 10003, "登录已过期")
				return
			}
			writeErr(w, 401, 10002, "签名错误")
			return
		}

		ctx := context.WithValue(r.Context(), "username", tk.Claims.(jwt.MapClaims)["username"])
		next(w, r.WithContext(ctx))
	}
}

func withLog(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		reqId := fmt.Sprintf("%d-%d", time.Now().UnixNano(), rand.Int63())
		w.Header().Set("x-request-id", reqId)

		next(w, r)

		logger.Info("request completed",
			"reqId", reqId,
			"method", r.Method,
			"path", r.URL.Path,
			"responseTime", time.Since(start).Milliseconds(),
		)
	}
}

func echoHandler(w http.ResponseWriter, r *http.Request) {
	name := r.URL.Query().Get("name")
	if name == "" {
		writeErr(w, 400, 10004, "参数name缺失")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]any{
		"code": 0,
		"data": name,
	})
}

func overviewHandler(w http.ResponseWriter, r *http.Request) {
	var o Overview
	if err := getJSON(r.Context(), base+"/internal/overview"+r.URL.Query().Get("overview"), &o); err != nil {
		writeErr(w, 503, 20001, "下游不可用")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]any{
		"code": 0,
		"data": o,
	})
}

func workspaceHandler(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2500*time.Millisecond)
	defer cancel()

	if !allow(clientIP(r)) {
		writeErr(w, 429, 40001, "请求过于频繁")
		return
	}

	overviewC := make(chan overviewRes, 1)
	recentC := make(chan recentRes, 1)

	go func() {
		var o Overview
		err := getJSON(ctx, base+"/internal/overview"+r.URL.Query().Get("overview"), &o)
		overviewC <- overviewRes{v: &o, err: err}
	}()

	go func() {
		var rec Recent
		err := getJSON(ctx, base+"/internal/recent"+r.URL.Query().Get("recent"), &rec)
		recentC <- recentRes{v: &rec, err: err}
	}()
	or := <-overviewC
	rr := <-recentC

	degraded := []string{}
	var overviewOut *Overview
	if or.err != nil {
		degraded = append(degraded, "overview")
	} else {
		overviewOut = or.v
	}

	var recentOut *Recent
	if rr.err != nil {
		degraded = append(degraded, "recent")
	} else {
		recentOut = rr.v
	}

	if overviewOut == nil && recentOut == nil {
		writeErr(w, 503, 20001, "上游全部不可用")
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]any{
		"code":    0,
		"message": "ok",
		"data": map[string]any{
			"overview": overviewOut,
			"recent":   recentOut,
			"degraded": degraded,
		},
	})
}

func main() {
	mux := http.NewServeMux()

	mux.HandleFunc("/hello", func(w http.ResponseWriter, r *http.Request) {
		name := r.URL.Query().Get("name")
		if name == "" {
			name = "world"
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]string{"msg": "hello," + name})
	})
	mux.HandleFunc("/echo", echoHandler)
	mux.HandleFunc("/api/overview", overviewHandler)
	mux.HandleFunc("/api/workspace", withLog(withAuth(workspaceHandler)))
	// mux.HandleFunc("/api/batch", batchHandler)

	srv := &http.Server{
		Addr:              ":3004",
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("监听失败", "err", err)
			panic(err)
		}
	}()
	logger.Info("服务已经启动", "addr", srv.Addr)

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	sig := <-quit
	logger.Info("收到退出信号", "signal", sig.String())

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := srv.Shutdown(ctx); err != nil {
		logger.Error("优雅关闭超时，强制关闭", "err", err)
		_ = srv.Close()
	}
	logger.Info("服务已退出")
}
