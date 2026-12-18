"""Bake mono terrain stems. Requires numpy, scipy, soundfile, and the CC0
HQ previews listed in public/audio/credits.md named <sound id>.mp3 in cwd.
Run from the input directory with output path as the first argument.
"""
from pathlib import Path
import sys
from functools import lru_cache
import numpy as np
from scipy.signal import sosfiltfilt, butter, resample_poly
import soundfile as sf

rate = 12000
output = Path(sys.argv[1])
output.mkdir(parents=True, exist_ok=True)

def band(a, lo, hi, order=3):
    return sosfiltfilt(butter(order, (lo,hi), 'bandpass', fs=rate, output='sos'), a)

def rms(a):
    return (a**2).mean()**.5

def unit(a):
    return a/rms(a)

@lru_cache(None)
def read(sound):
    raw, sr = sf.read(str(sound)+'.mp3', always_2d=True)
    return raw.mean(axis=1), sr

def loop(sound, start, speed, lo, hi, seconds, cross=1.5):
    a, sr = read(sound)
    # Keep the irregular tremors intact. Time and pitch move together.
    ix = int(sr*start)
    n = int((seconds+cross)*rate)
    m = round(sr*speed)
    y = resample_poly(a[ix:ix+round((seconds+cross)*m)+3],rate,m)[:n]
    assert len(y)==n,(sound, len(y),n)
    b = band(y,lo,hi)
    if sound==389303:
        # Round the close microphone clicks, preserving broad collapses.
        power = sosfiltfilt(butter(1, 14, fs=rate, output='sos'), b*b)
        b /= np.sqrt(.025*rms(b)**2+np.maximum(0,power))
    # Level the long gaps but retain the attack and fall of each roll.
    power = sosfiltfilt(butter(1, .39, fs=rate, output='sos'), b*b)
    b /= np.sqrt(.18*rms(b)**2+np.maximum(0,power))
    fade = int(cross*rate)
    ang = np.linspace(0, np.pi/2, fade)
    b[:fade] = b[:fade]*np.sin(ang)+b[-fade:]*np.cos(ang)
    return unit(b[:-fade])

def print_stem(stem, a, body):
    # Parallel asymmetric saturation. Put some of the rolling fundamental
    # into the first few audible octaves for laptop playback.
    pad = rate
    s = np.pad(unit(a), pad, mode='wrap')
    edge = band(np.tanh(s*1.48+.47),86,305)[pad:-pad]
    s = unit(a)+.40*unit(edge)+body
    out = np.tanh(unit(s)*.245)*.91
    print(stem,'RMS',rms(out),'Peak',abs(out).max())
    sf.write(output/(stem+'.wav'),out,rate,subtype='PCM_16')

# The air mass. Two storm rolls arrive at different speeds on a continuous
# broad bed, leaving the top octaves for the live spray and wind filters.
n=27
a=loop(648668,47,.76,26,106,n)+.71*loop(393634,1,.64,23,88,n)
a+=.66*loop(149377,12,.49,29,150,n)
b=.45*loop(648668,4,.69,95,239,n)+.33*loop(149377,14,.59,112,355,n)
print_stem('front',a,b)

# Ground moving under load. Slow impacts break up the steady forward motion.
n=19
a=loop(141835,37,.58,38,154,n)+.56*loop(389303,.1,.42,28,104,n)
a+=.54*loop(648668,4,.61,29,78,n)
b=.49*loop(141835,24,.36,105,392,n)+.19*loop(389303,1.7,.33,145,785,n)+.33*loop(149377,10,.59,162,545,n)
print_stem('shear',a,b)

n=13
a=loop(149377,14,.87,41,141,n)+.58*loop(141835,38,.64,59,107,n)
b=.55*loop(141835,29,.62,110,506,n)+.18*loop(389303,.32,.69,321,1510,n)
print_stem('crawler',a,b)

# Distant courtyards. Overlap two gatherings at independent speeds so
# that no one conversation follows the listener from stall to stall.
n = 22
a = loop(182738, 17, .91, 135, 1860, n) + .79 * loop(546676, 14, 1.03, 155, 1710, n)
sf.write(output / 'court.wav', .8*np.tanh(.21*unit(a)), rate, subtype='PCM_16')

# Close foley is one-shot audio. A soft cloth movement leads the clasp.
# The lower bubbles and the high metal resonance overlap but settle at
# different times as liquid passes into the travel flask.
def cut(sound, start, length, speed=1, lo=100, hi=5400):
    raw, sr = read(sound)
    first = round(start * sr)
    size = round(length * rate)
    x = resample_poly(raw[first:first + round(length*speed*sr) + 12], rate, round(sr*speed))[:size]
    x = band(x,lo,hi)
    for side, secs in ((x,.018), (x[::-1],.065)):
        n = round(rate * secs)
        side[:n] *= .5-.5*np.cos(np.linspace(0,np.pi,n))
    return unit(x)

def foley(name, layers):
    end = max(round(start*rate)+len(src) for start, _, src in layers)
    mix = np.zeros(end)
    for start, gain, src in layers:
        i = round(start*rate)
        mix[i:i+len(src)] += src*gain
    sf.write(output / (name+'.wav'), .83*np.tanh(.16*unit(mix)), rate, subtype='PCM_16')

foley('clasp', [
    (0, .66, cut(811341,.012,.455,1.11)),
    (.12, 1, cut(722039,.058,.46,.96)),
])
foley('flask', [
    (0,.68,cut(722039,1.54,.44,1.16,120,4900)),
    (.155,.97,cut(661609,.49,1.17,1.17,74,2300)),
    (.105,.39,cut(536953,.045,1.02,.83,223,4600)),
    (.999,.42,cut(811341,.012,.43)),
])


# Steel expanding and slipping in the wind. A quiet contact microphone
# supplies the clicks and the longer strain comes from a rusted hinge.
n=32
thin=loop(815606,0,.31,86,2030,n)
frame=loop(207993,6.07,.205,36,815,n)
time=np.arange(n*rate)/rate
# Suppress the loudest squeal. Two short returns off the empty hull.
thin*=1-.95*np.exp(-((time-11)/2.2)**4)
y=frame*(.53+.19*np.cos(time*.786))+.7*thin
y+=.20*np.roll(y,873)+.125*np.roll(y,1754)
sf.write(output/'rigging.wav',.85*np.tanh(y*.195),rate,subtype='PCM_16')
