#!/usr/bin/env python3
"""Builds the seven captioned lesson videos in public/videos from the lesson text in src/data/realms.

Each video is a silent slide video (introduction, the lesson's slides, a recap). Needs Pillow and ffmpeg.
Replace any of them with a recorded video by changing the `video` entry in src/data/content/lessons.json.
Run from the project root:  python3 tools/make-lesson-videos.py
"""
import json, os, subprocess, tempfile, textwrap
from PIL import Image, ImageDraw, ImageFont

W, H = 1280, 720
SECONDS_PER_CARD = 25
FONT_DIR = '/usr/share/fonts/truetype/dejavu/'
bold = lambda n: ImageFont.truetype(FONT_DIR + 'DejaVuSerif-Bold.ttf', n)
reg = lambda n: ImageFont.truetype(FONT_DIR + 'DejaVuSerif.ttf', n)

RECAP = {
    1: ("A good setting is a feeling you can walk through. Choose details that match the mood, and let repeated images hint at the theme.",
        "Describe your own street in winter using two senses, so that it feels like loneliness."),
    2: ("Say less and mean more. Word choice, imagery and what is left unsaid carry the tension.",
        "Rewrite a goodbye so the characters never say goodbye or I love you."),
    3: ("Characters break when what they want collides with what they fear. Asides and foils show the gap.",
        "Write a short aside where a character admits to the audience one thing they hide from everyone else."),
    4: ("Conflict grows stronger when both sides have real reasons and the stakes rise one step at a time.",
        "List three steps that raise the stakes in a dispute between two fair-minded characters."),
    5: ("Order and speed shape a plot's effect. Subplots that mirror the main plot, and irony that lets the audience know more, pay off at the climax.",
        "Sketch a five-part plot, then add a subplot that mirrors it."),
    6: ("A story inside a story works like a mirror. Symbols let it say what plain statements cannot.",
        "Choose one prop and write what it comes to stand for across three scenes."),
    7: ("Strong writing comes when setting, character, plot, conflict and dialogue all point toward one theme.",
        "Take a draft scene, name its weakest element, and fix only that one."),
}

def wrap(draw, text, font, width):
    words, lines, line = text.split(), [], ''
    for w in words:
        trial = (line + ' ' + w).strip()
        if draw.textlength(trial, font=font) <= width:
            line = trial
        else:
            lines.append(line); line = w
    if line: lines.append(line)
    return lines

def card(kicker, heading, body, index, total, path):
    img = Image.new('RGB', (W, H), '#f1e4c3')
    d = ImageDraw.Draw(img)
    d.rectangle([24, 24, W - 24, H - 24], outline='#5a3b1f', width=6)
    d.rectangle([40, 40, W - 40, H - 40], outline='#c9a24a', width=2)
    d.text((90, 80), kicker.upper(), font=bold(26), fill='#8a5a1f')
    y = 130
    for line in wrap(d, heading, bold(44), W - 180):
        d.text((90, y), line, font=bold(44), fill='#3d2466'); y += 58
    y += 20
    for line in wrap(d, body, reg(34), W - 180):
        d.text((90, y), line, font=reg(34), fill='#2a1d12'); y += 48
    for i in range(total):
        cx = W // 2 - (total - 1) * 16 + i * 32
        d.ellipse([cx - 8, H - 82, cx + 8, H - 66], fill='#3d2466' if i == index else '#d8c79d', outline='#5a3b1f')
    d.text((90, H - 90), "The Unbound Folio", font=reg(22), fill='#8a5a1f')
    img.save(path)

def stamp(sec):
    return f"{int(sec // 3600):02d}:{int(sec % 3600 // 60):02d}:{int(sec % 60):02d}.000"

root = os.getcwd()
out_dir = os.path.join(root, 'public', 'videos')
os.makedirs(out_dir, exist_ok=True)
for n in range(1, 8):
    realm = json.load(open(os.path.join(root, 'src/data/realms', f'realm{n}.json')))
    lesson = realm['lesson']
    recap, tryit = RECAP[n]
    cards = [(f'The Muse\'s Scroll - Lesson {n} of 7', lesson['title'], 'Watch the lesson, read the notes, then show what you have learned.')]
    cards += [('Lesson', s['heading'], s['body']) for s in lesson['slides']]
    cards.append(('Remember', 'In short', recap + '  Try it: ' + tryit))
    with tempfile.TemporaryDirectory() as tmp:
        vtt = ['WEBVTT', '']
        listing = []
        for i, (kicker, heading, body) in enumerate(cards):
            frame = os.path.join(tmp, f'c{i}.png')
            card(kicker, heading, body, i, len(cards), frame)
            listing += [f"file '{frame}'", f'duration {SECONDS_PER_CARD}']
            vtt += [f'{stamp(i * SECONDS_PER_CARD)} --> {stamp((i + 1) * SECONDS_PER_CARD - 0.5)}', f'{heading}. {body}', '']
            if i == 0:
                Image.open(frame).save(os.path.join(out_dir, f'realm{n}-lesson.jpg'), quality=82)
        listing += [f"file '{os.path.join(tmp, f'c{len(cards) - 1}.png')}'"]
        open(os.path.join(tmp, 'list.txt'), 'w').write('\n'.join(listing))
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', os.path.join(tmp, 'list.txt'),
                        '-vf', 'fps=5,format=yuv420p', '-c:v', 'libx264', '-crf', '30', '-preset', 'slow', '-movflags', '+faststart',
                        os.path.join(out_dir, f'realm{n}-lesson.mp4')], check=True)
    open(os.path.join(out_dir, f'realm{n}-lesson.vtt'), 'w').write('\n'.join(vtt))
    print(f'realm {n}: {len(cards)} cards, {len(cards) * SECONDS_PER_CARD}s')
