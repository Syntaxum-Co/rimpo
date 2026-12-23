"""Photographs the whole screen at set times and prints the pictures into the log."""
import base64, io, subprocess, sys, time
from PIL import Image, ImageGrab

def grab(name):
    if sys.argv[1] == "android":
        raw = subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True).stdout
        picture = Image.open(io.BytesIO(raw))
    elif sys.platform == "darwin":
        subprocess.run(["screencapture", "-x", "/tmp/s.png"], check=True); picture = Image.open("/tmp/s.png")
    else: picture = ImageGrab.grab()
    picture = picture.convert("RGB"); picture.thumbnail((1920, 1920))
    out = io.BytesIO(); picture.save(out, "JPEG", quality=82)
    data = base64.b64encode(out.getvalue()).decode()
    print(f"PHOTO {name} BEGIN")
    for i in range(0, len(data), 4000): print("P:" + data[i:i+4000])
    print(f"PHOTO {name} END", flush=True)

began = time.time()
for at in map(float, sys.argv[2].split(",")):
    time.sleep(max(0, began + at - time.time()))
    try: grab(f"{sys.argv[1]}-{at:g}")
    except Exception as error: print("no photo", error, flush=True)
