"""Render Last Barge, a 24-bar instrumental lament for Greylock.
Requires NumPy, SciPy and FFmpeg. All sounds are synthesized here.
"""
from pathlib import Path
import subprocess
import tempfile

import numpy as np
from scipy import signal
from scipy.io import wavfile

RATE = 44100
BEAT = 1.0  # 60 bpm, 4/4
BAR = 4 * BEAT
FRAMES = round(24 * BAR * RATE)
TAU = 2*np.pi
OUT = Path(__file__).resolve().parents[1] / 'game/assets/audio/last-barge.mp3'


def time_axis(seconds):
    return np.arange(round(seconds*RATE))/RATE


def hz(note):
    return 440*2**((note-69)/12)


def noise_band(rng, t, lo, hi):
    sos = signal.butter(2, [lo,hi], fs=RATE, btype='bandpass', output='sos')
    out = signal.sosfilt(sos, rng.normal(size=len(t)))
    return out / max(.001, np.std(out))


def bowed(rng, note, held, bass=False, pickup=0):
    release = .32 if bass else .24
    t = time_axis(held + release*5)
    f = hz(note)
    # A little portamento, a delayed vibrato and slight pressure changes within
    # a single bow. Keep the upper body resonances audible on a small speaker.
    vibrato = np.minimum(1,t/.65)*np.sin(TAU*(4.25*t + .046*np.sin(t*2.6)))
    cents = -pickup*np.exp(-t/.14) + (2.1 if bass else 8.2)*vibrato
    cents += 1.5*np.sin(t*2.2+rng.uniform(0,TAU))
    phase = np.cumsum(TAU*f*2**(cents/1200)/RATE)
    sustain = np.sin(np.pi*np.minimum(t/held,1))
    body = np.zeros_like(t)
    for k in range(1,19):
        freq = k*f
        response = (.58 + .72*np.exp(-((freq-255)/115)**2)
                    + .62*np.exp(-((freq-530)/190)**2))
        weight = response/k**(1.32 if bass else 1.23)
        body += weight*(1+.20*sustain*k/(k+3))*np.sin(k*phase+.18*k)
    hair = noise_band(rng,t,600 if bass else 940,2400)
    env = (-np.expm1(-t/(.22 if bass else .13)))*(.77+.23*sustain)
    env *= np.exp(-np.maximum(0,t-held)/release)
    return (body + (.013+.024*np.exp(-t/.12))*hair)*env


def felt_key(rng, note, held):
    t = time_axis(held+.90)
    f = hz(note)
    y = np.zeros_like(t)
    for stretch in (.9993,1.0007):
        for k in range(1,10):
            decay = 1.6/(1+.29*k)
            y += (np.sin(TAU*f*stretch*k*np.sqrt(1+.00012*k*k)*t)
                  * np.exp(-t/decay)*abs(np.sin(.22*np.pi*k))/k**1.48)
    y += .023*noise_band(rng,t,320,1600)*np.exp(-t/.032)
    return y*(-np.expm1(-t/.009))*np.exp(-np.maximum(0,t-held)/.17)


def muffled_impact(rng):
    t = time_axis(.72)
    skin = np.sin(TAU*(49*t+.72*(-np.expm1(-t/.061))))
    wood = np.sin(TAU*168*t+.19)*np.exp(-t/.072)
    return (-np.expm1(-t/.006))*(skin*np.exp(-t/.16)+.33*wood
                                  +.057*noise_band(rng,t,140,900)*np.exp(-t/.041))


# Each line is (bar, beat, MIDI note, held beats). Long suspensions and an
# answer a register lower in the last eight bars leave space between phrases.
CELLO = [
    (0,.38,55,2.60),(0,3.38,56,1.37),(1,1.02,55,2.28),(2,.23,51,3.12),
    (3,.66,50,1.96),(3,3.04,48,2.45),(5,.38,53,2.9),(6,.29,51,2.38),
    (6,3.09,50,1.76),(7,1.31,47,1.94),
    (8,.40,55,2.68),(8,3.47,56,1.45),(9,1.16,58,2.31),(10,.13,60,3.24),
    (11,.27,59,1.66),(11,2.39,55,2.54),(12,1.21,53,2.06),(13,.18,51,3.08),
    (14,.34,50,2.63),(15,.53,47,2.1),
    (16,.49,48,2.56),(16,3.5,49,1.24),(17,1.12,48,2.40),
    (18,.35,44,3.05),(19,1.05,43,2.26),(20,.40,46,3.08),
    (21,1.03,44,2.44),(22,.47,43,3.73),(23,1.25,50,1.78)
]
# Root and two slow-moving interior voices, with the middle phrase pushing
# against the tonic pedal before the bass descends again.
HARMONY = [
    (36,51,55),(34,50,55),(32,48,55),(31,47,53),
    (36,48,51),(29,48,56),(32,48,51),(31,47,50),
    (36,51,55),(36,50,56),(32,51,55),(31,47,53),
    (29,48,55),(32,48,55),(38,48,53),(31,47,53),
    (36,51,55),(34,50,53),(32,48,51),(31,47,50),
    (34,50,53),(32,48,51),(31,48,53),(31,47,50)
]


def render():
    rng = np.random.default_rng(51438)
    mix = np.zeros((FRAMES,2),dtype=np.float32)
    room = np.zeros(FRAMES,dtype=np.float32)

    def add(at, sound, gain, pan, send):
        idx = round(at*RATE)%FRAMES
        dry = np.asarray(sound*gain,dtype=np.float32)
        stereo = dry[:,None]*np.array([np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)])
        n = min(len(dry),FRAMES-idx)
        mix[idx:idx+n] += stereo[:n]
        room[idx:idx+n] += send*dry[:n]
        if n<len(dry):
            mix[:len(dry)-n] += stereo[n:]
            room[:len(dry)-n] += send*dry[n:]

    for bar,(root,inner,upper) in enumerate(HARMONY):
        at = bar*BAR
        add(at,bowed(rng,root,3.29 if bar%4!=3 else 2.67,bass=True),.285,-.07,.18)
        if 8<=bar<16:
            add(at+.59,bowed(rng,inner,2.64),.115,-.38,.35)
        if bar in (0,4,8,10,12,16,20):
            add(at+.035,muffled_impact(rng),.14,0,.25)
        if bar in (1,3,5,7,10,13,15,17,19,21,23):
            # Slightly rolled dyad after the bow has spoken; alternate a
            # single key with the dyad so the response doesn't become a beat.
            when = at+(2.71 if bar%4==1 else 2.16)
            add(when,felt_key(rng,inner,1.08),.145,-.23,.42)
            if bar%4!=1:
                add(when+.097,felt_key(rng,upper,1.31),.115,.02,.40)
    for bar,beat,note,held in CELLO:
        add(bar*BAR+beat*BEAT,bowed(rng,note,held,pickup=11 if beat>2 else 4),
            .33 if 8<=bar<16 else .295,.16,.29)

    # The room and note releases wrap into the downbeat of the next cycle.
    for ch in range(2):
        t=time_axis(1.82)
        ir=signal.sosfilt(signal.butter(2,2050,fs=RATE,output='sos'),rng.normal(size=len(t)))
        ir*=np.exp(-t/.29)*(-np.expm1(-t/.033))
        ir*=.48/np.sqrt(np.sum(ir**2))
        for delay,amp in [(31,.24),(59,.17),(89,.12),(137,.072)]:
            ir[round((delay+ch*6)*RATE/1000)]+=amp
        wet=signal.fftconvolve(room,ir,mode='full')
        mix[:,ch]+=wet[:FRAMES]
        mix[:len(wet)-FRAMES,ch]+=wet[FRAMES:]
    mix=np.tanh(mix*1.13)
    return np.int16(mix*(.48*32767/np.max(np.abs(mix))))


if __name__=='__main__':
    OUT.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        wav=Path(tmp)/'mix.wav'
        wavfile.write(wav,RATE,render())
        subprocess.run(['ffmpeg','-v','error','-y','-i',str(wav),'-c:a','libmp3lame',
                        '-b:a','128k','-metadata','title=末班驳船','-metadata','artist=Greylock',
                        str(OUT)],check=True)
