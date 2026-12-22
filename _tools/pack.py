# Turns the baked light into the images the page loads, and prints SCALE for main.js.
import os
import numpy as np
from PIL import Image,ImageFilter
O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out',''); D=os.path.join(O,'..','..','assets','house','')
os.makedirs(D,exist_ok=True)
def blur(a,r):
    # soften the last render noise, one float channel at a time
    if not r: return a
    k=np.exp(-np.arange(-3,4)**2/(2*r*r)); k/=k.sum()
    for ax in (0,1): a=sum(np.roll(a,i-3,ax)*k[i] for i in range(7))
    return a
for n,q,r in (('house_albedo',84,0),('chair_albedo',86,0),('house_sky',90,.6),('house_lamp',90,.6),('chair_sky',90,.6),('room_sky',94,1.0)):
    a=np.load(O+n+'.npy'); a=blur(a,r); m=1.0 if 'albedo' in n else float(np.percentile(a.max(2),99.8))
    v=np.sqrt(np.clip(a/m,0,1)); Image.fromarray((v*255+np.random.rand(*v.shape)).clip(0,255).astype('uint8')).save(D+n.replace('_','-')+'.jpg',quality=q,subsampling=0); print(n,'scale',round(m,4))
Image.open(O+'inside.png').convert('RGB').save(D+'inside.jpg',quality=90)
import shutil; shutil.copy(O+'scene.glb',D+'scene.glb')
