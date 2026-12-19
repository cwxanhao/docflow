package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"time"
)

var client = &http.Client{
	Timeout: 2 * time.Second,
	Transport: &http.Transport{
		MaxIdleConns:        100,
		MaxIdleConnsPerHost: 20,
		IdleConnTimeout:     90 * time.Second,
	},
}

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

func getJSON(url string, out any) error {
	resp, err := client.Get(url)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return fmt.Errorf("%s status %d", url, resp.StatusCode)
	}
	return json.NewDecoder(resp.Body).Decode(out)
}

func workspaceHandler(w http.ResponseWriter, r *http.Request) {
	overviewC := make(chan overviewRes, 1)
	recentC := make(chan recentRes, 1)

	go func() {
		var o Overview
		err := getJSON("http://localhost:3000/internal/overview"+r.URL.Query().Get("overview"), &o)
		overviewC <- overviewRes{v: &o, err: err}
	}()

	go func() {
		var rec Recent
		err := getJSON("http://localhost:3000/internal/recent"+r.URL.Query().Get("recent"), &rec)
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
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(503)
		json.NewEncoder(w).Encode(map[string]any{
			"code":    20001,
			"message": "上游全部不可用",
		})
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
	http.HandleFunc("/hello", func(w http.ResponseWriter, r *http.Request) {
		name := r.URL.Query().Get("name")
		if name == "" {
			name = "world"
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]string{"msg": "hello," + name})
	})
	http.HandleFunc("/api/workspace", workspaceHandler)
	if err := http.ListenAndServe(":3003", nil); err != nil {
		panic(err)
	}
}
