package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
)

var client = &http.Client{Timeout: 2 * time.Second}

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
		return fmt.Errorf("status %d", resp.StatusCode)
	}
	return json.NewDecoder(resp.Body).Decode(out)
}

func main() {
	r := gin.Default()

	r.GET("/api/workspace", func(c *gin.Context) {
		overviewC := make(chan overviewRes, 1)
		recentC := make(chan recentRes, 1)

		go func() {
			var o Overview
			err := getJSON("http://localhost:3000/internal/overview"+c.Query("overview"), &o)
			overviewC <- overviewRes{v: &o, err: err}
		}()

		go func() {
			var rec Recent
			err := getJSON("http://localhost:3000/internal/recent"+c.Query("recent"), &rec)
			recentC <- recentRes{v: &rec, err: err}
		}()

		or := <-overviewC
		rr := <-recentC

		degraded := []string{}
		var overviewOut *Overview
		var recentOut *Recent

		if or.err != nil {
			degraded = append(degraded, "overview")
		} else {
			overviewOut = or.v
		}

		if rr.err != nil {
			degraded = append(degraded, "recent")
		} else {
			recentOut = rr.v
		}

		if overviewOut == nil && recentOut == nil {
			c.JSON(503, gin.H{"code": 20001, "message": "上游全部不可用"})
			return
		}
		c.JSON(200, gin.H{
			"code":    0,
			"message": "ok",
			"data": gin.H{
				"overview": overviewOut,
				"recent":   recentOut,
				"degraded": degraded,
			},
		})
	})

	r.GET("/ping", func(c *gin.Context) {
		c.JSON(200, gin.H{"msg": "pong"})
	})

	r.Run(":3002")
}
