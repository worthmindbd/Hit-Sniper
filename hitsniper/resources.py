"""Machine specs, live resource usage, and a recommended number of concurrent browsers."""
from __future__ import annotations

import os
import platform

import psutil

GB = 1024 ** 3
# Measured rough footprint of one Chromium page doing outreach work (renderer + share of browser/GPU processes).
RAM_PER_BROWSER_GB = {"headless": 0.35, "headed": 0.5}
HEADROOM_GB = 0.75   # keep free for the OS and your other apps
HARD_MAX = 16

psutil.cpu_percent(interval=None)  # prime the counter so the first real reading isn't 0


def _cpu_name() -> str:
    try:
        if platform.system() == "Linux":
            with open("/proc/cpuinfo") as f:
                for line in f:
                    if line.startswith("model name"):
                        return line.split(":", 1)[1].strip()
        if platform.system() == "Darwin":
            return os.popen("sysctl -n machdep.cpu.brand_string").read().strip() or platform.processor()
    except OSError:
        pass
    return platform.processor() or platform.machine()


def specs() -> dict:
    mem = psutil.virtual_memory()
    return {
        "cpu_model": _cpu_name(),
        "cores_physical": psutil.cpu_count(logical=False) or psutil.cpu_count() or 1,
        "cores_logical": psutil.cpu_count() or 1,
        "ram_total_gb": round(mem.total / GB, 1),
        "ram_available_gb": round(mem.available / GB, 1),
        "os": f"{platform.system()} {platform.release()}",
    }


def recommend(s: dict, headless: bool = True) -> dict:
    """Browsers spend most of their time waiting on the network, so CPU cores and free memory are the limits."""
    per = RAM_PER_BROWSER_GB["headless" if headless else "headed"]
    by_ram = max(1, int((s["ram_available_gb"] - HEADROOM_GB) / per))
    physical, logical = s["cores_physical"], s["cores_logical"]
    recommended = max(1, min(by_ram, physical, 8))
    maximum = max(recommended, min(by_ram, logical, HARD_MAX))
    limit = "memory" if by_ram <= physical else "CPU"
    reason = (
        f"{physical} CPU cores ({logical} threads) and {s['ram_available_gb']} GB free memory. "
        f"Each {'headless' if headless else 'visible'} browser needs about {int(per * 1000)} MB and part of a core "
        f"while pages load. {recommended} keeps your computer responsive; up to {maximum} is possible "
        f"if you're not using it for anything else."
    )
    if limit == "memory" and recommended < physical:
        reason += " Free memory is the limit — closing other apps raises it."
    return {"recommended": recommended, "max": maximum, "by_ram": by_ram, "limit": limit, "reason": reason}


def usage() -> dict:
    """Current CPU/RAM, and how much the automation's Chromium processes are using."""
    mem = psutil.virtual_memory()
    browser_rss = 0
    browser_procs = 0
    try:
        for child in psutil.Process().children(recursive=True):
            try:
                name = child.name().lower()
                if "chrom" in name or "headless_shell" in name:
                    browser_rss += child.memory_info().rss
                    browser_procs += 1
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                continue
    except psutil.Error:
        pass
    return {
        "cpu_percent": round(psutil.cpu_percent(interval=None), 1),
        "ram_percent": round(mem.percent, 1),
        "ram_used_gb": round((mem.total - mem.available) / GB, 1),
        "ram_total_gb": round(mem.total / GB, 1),
        "browser_ram_gb": round(browser_rss / GB, 2),
        "browser_processes": browser_procs,
    }
