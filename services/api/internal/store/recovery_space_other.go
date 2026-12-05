//go:build !windows && !darwin && !linux

package store

// Other platforms still enforce the archive budget and propagate write errors.
func availableRecoveryBytes(string) (uint64, error) { return uint64(recoveryLimit), nil }
