"""
Classical Pan-Tompkins QRS and R-Peak Detection Algorithm (Pan & Tompkins, 1985).

Optimized for single-lead ECG recordings sampled at 360 Hz (MIT-BIH native frequency).
Pipeline:
1. 5-15 Hz zero-phase Butterworth bandpass filter.
2. 5-point derivative operator: y[n] = (2x[n] + x[n-1] - x[n-3] - 2x[n-4]) / 8.
3. Amplitude squaring: y[n] = x^2[n].
4. Moving Window Integrator (MWI) of length W = round(0.150 * fs).
5. Adaptive dual-thresholding with running averages SPKI and NPKI.
6. Searchback for missed beats when RR > 1.66 * RR_avg.
7. Refractory blanking (200 ms).
8. Local peak apex alignment to bandpassed/raw ECG signal within search window.
"""

from typing import List
import numpy as np
import scipy.signal as signal


def pan_tompkins_detector(ecg: np.ndarray, fs: float = 360.0) -> List[int]:
    """Detects R-peak sample indices from an ECG signal using the Pan-Tompkins algorithm.

    Parameters
    ----------
    ecg : np.ndarray
        1D ECG waveform signal.
    fs : float
        Sampling frequency in Hertz (default: 360.0).

    Returns
    -------
    List[int]
        Sorted list of integer sample indices corresponding to detected R-peaks.
    """
    if ecg is None or len(ecg) < int(fs * 0.5):
        return []

    ecg_arr = np.asarray(ecg, dtype=np.float32)
    n_samples = len(ecg_arr)

    # 1. Bandpass Filter (5 - 15 Hz)
    nyq = 0.5 * fs
    low = max(0.01, 5.0 / nyq)
    high = min(0.99, 15.0 / nyq)
    b, a = signal.butter(2, [low, high], btype="bandpass")
    try:
        filtered = signal.filtfilt(b, a, ecg_arr)
    except Exception:
        filtered = signal.lfilter(b, a, ecg_arr)

    # 2. 5-Point Derivative Filter
    # y[n] = (1/8) * (2*x[n] + x[n-1] - x[n-3] - 2*x[n-4])
    diff_kernel = np.array([2.0, 1.0, 0.0, -1.0, -2.0], dtype=np.float32) / 8.0
    diff = np.convolve(filtered, diff_kernel, mode="same")

    # 3. Squaring
    squared = diff ** 2

    # 4. Moving Window Integration (MWI)
    w_size = max(5, int(round(0.150 * fs)))
    kernel = np.ones(w_size, dtype=np.float32) / float(w_size)
    mwi = np.convolve(squared, kernel, mode="same")

    # 5. Dual-Threshold Peak Detection
    min_dist = max(3, int(0.200 * fs))  # 200 ms refractory blanking
    peaks, _ = signal.find_peaks(mwi, distance=min_dist)

    if len(peaks) == 0:
        return []

    # Initial calibration over the first 2 seconds (or full signal if shorter)
    init_win = min(n_samples, int(2.0 * fs))
    mwi_init = mwi[:init_win] if init_win > 0 else mwi
    max_init = float(np.max(mwi_init)) if len(mwi_init) > 0 else 1.0
    mean_init = float(np.mean(mwi_init)) if len(mwi_init) > 0 else 0.1

    spki = max_init * 0.33
    npki = mean_init * 0.5
    th1 = npki + 0.25 * (spki - npki)
    th2 = 0.5 * th1

    confirmed_mwi_peaks = []
    rr_intervals = []
    rr_avg = int(0.800 * fs)

    for p in peaks:
        val = float(mwi[p])

        # Searchback if interval > 1.66 * rr_avg
        if len(confirmed_mwi_peaks) > 0 and (p - confirmed_mwi_peaks[-1]) > int(1.66 * rr_avg):
            sb_candidates = [
                pk for pk in peaks
                if (confirmed_mwi_peaks[-1] + min_dist) < pk < p and mwi[pk] > th2
            ]
            for sb_p in sb_candidates:
                confirmed_mwi_peaks.append(sb_p)
                spki = 0.25 * float(mwi[sb_p]) + 0.75 * spki
                th1 = npki + 0.25 * (spki - npki)
                th2 = 0.5 * th1
                if len(confirmed_mwi_peaks) >= 2:
                    rr_intervals.append(confirmed_mwi_peaks[-1] - confirmed_mwi_peaks[-2])
                    rr_avg = int(np.mean(rr_intervals[-8:]))

        if val > th1:
            confirmed_mwi_peaks.append(p)
            spki = 0.125 * val + 0.875 * spki
            if len(confirmed_mwi_peaks) >= 2:
                rr_intervals.append(confirmed_mwi_peaks[-1] - confirmed_mwi_peaks[-2])
                rr_avg = int(np.mean(rr_intervals[-8:]))
        else:
            npki = 0.125 * val + 0.875 * npki

        th1 = npki + 0.25 * (spki - npki)
        th2 = 0.5 * th1

    if len(confirmed_mwi_peaks) == 0:
        return []

    # 6. Local Peak Alignment to the R-wave apex in the bandpassed signal
    # Search window [-w_size, w_size // 2] around MWI peak
    aligned_peaks = []
    for mwi_p in sorted(list(set(confirmed_mwi_peaks))):
        win_start = max(0, mwi_p - w_size)
        win_end = min(n_samples, mwi_p + w_size // 2)
        if win_end > win_start:
            offset = int(np.argmax(np.abs(filtered[win_start:win_end])))
            aligned_peaks.append(win_start + offset)

    # 7. Deduplicate and enforce refractory blanking (200 ms)
    final_peaks: List[int] = []
    for rp in sorted(aligned_peaks):
        if not final_peaks or (rp - final_peaks[-1]) > min_dist:
            final_peaks.append(rp)
        else:
            # If two peaks are within 200 ms, select the one with larger amplitude
            prev_rp = final_peaks[-1]
            if np.abs(filtered[rp]) > np.abs(filtered[prev_rp]):
                final_peaks[-1] = rp

    return final_peaks
