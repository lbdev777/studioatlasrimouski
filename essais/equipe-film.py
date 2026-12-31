# Monte le film de la phase 1 à partir des images prises pendant le scénario (equipe_e2e.py film) : une séquence par scène,
# chaque image tenue le temps réel qui la sépare de la suivante, la légende dans une bande sous l'écran ; puis tout bout à bout.
import json, os, subprocess, sys
os.chdir(os.environ.get("SORTIE", "/tmp"))
D = "p1/film"; J = json.load(open(f"{D}/scenes.json")); POLICE = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
liste = []
for i, s in enumerate(J["scenes"]):
    im = [x for x in J["images"] if x[2] == i]
    if not im: continue
    with open(f"{D}/c{i}.txt", "w") as f:
        f.write("ffconcat version 1.0\n")
        for k, (n, t, _) in enumerate(im):
            fin = im[k + 1][1] if k + 1 < len(im) else s["fin"]
            f.write(f"file 'i{n:05d}.jpg'\nduration {max(0.04, fin - t):.3f}\n")
        f.write(f"file 'i{im[-1][0]:05d}.jpg'\n")
    open(f"{D}/l{i}.txt", "w").write(s["legende"])
    sortie = f"{D}/s{i:02d}.mp4"; tmp = f"{D}/s{i:02d}.tmp.mp4"
    # La légende a sa propre bande sous l'écran : elle ne cache rien de l'interface.
    filtre = (f"fps=30,scale=1280:800:flags=lanczos,pad=1280:856:0:0:color=0x0B1B33,"
              f"drawtext=fontfile={POLICE}:textfile={D}/l{i}.txt:fontcolor=0xF3F9FB:fontsize=21:x=24:y=818,format=yuv420p")
    r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", f"{D}/c{i}.txt", "-vf", filtre, "-c:v", "libx264", "-crf", "20", "-preset", "veryfast", "-an", tmp])
    if r.returncode: sys.exit(f"scène {i} : ffmpeg a échoué")
    os.replace(tmp, sortie); liste.append(sortie); print(f"scène {i:2d} : {s['fin'] - s['debut']:5.1f} s, {len(im):3d} images  {s['legende'][:60]}")
open(f"{D}/liste.txt", "w").write("".join(f"file '{os.path.basename(x)}'\n" for x in liste))
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", f"{D}/liste.txt", "-c", "copy", "-movflags", "+faststart", "p1/phase-1-demonstration.tmp.mp4"], check=True)
os.replace("p1/phase-1-demonstration.tmp.mp4", "p1/phase-1-demonstration.mp4")
print(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration,size", "-of", "csv=p=0", "p1/phase-1-demonstration.mp4"], capture_output=True, text=True).stdout)
