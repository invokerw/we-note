package store

import "golang.org/x/sys/windows"

func availableRecoveryBytes(path string) (uint64, error) {
	ptr, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return 0, err
	}
	var free uint64
	err = windows.GetDiskFreeSpaceEx(ptr, &free, nil, nil)
	return free, err
}
