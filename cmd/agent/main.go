package main

import (
	"fmt"
	"os"
)

// M0 placeholder entrypoint for the AEGIS endpoint agent.
// Full TLS one-time enrollment, mTLS gRPC streaming, local spool, and Windows/Linux collectors are scheduled for M3.
func main() {
	fmt.Println("aegis-agent 0.1.0-m0: collectors and mTLS enrollment are scheduled for M3 SIEM Pipeline.")
	fmt.Println("No covert collection or remote shell capabilities are enabled.")
	os.Exit(0)
}
