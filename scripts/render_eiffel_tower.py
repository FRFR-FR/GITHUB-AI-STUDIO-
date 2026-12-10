#!/usr/bin/env python3
"""Build a 3-minute, image-only, editable Eiffel Tower documentary for GITHUB Editor.

Creates 120 unique imported image layers (20 scenes x 6 layers), an editable editor ZIP,
a rendered 720p MP4, source/credit files, and a preview page. Historical photos are
accepted only when Wikimedia Commons reports a public-domain/CC licence. The location
map is rendered from real OpenStreetMap tiles with visible attribution.
"""
from __future__ import annotations
import argparse, hashlib, io, json, math, os, random, re, subprocess, sys, time, zipfile
from datetime import datetime, timezone
from pathlib import Path
import requests
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps

W, H, FPS = 1280, 720, 24
SCENE_SECONDS = 9
FRAMES_PER_SCENE = FPS * SCENE_SECONDS
PALETTE = {
    "ink": "#19120f", "deep": "#2a1c16", "brown": "#553528",
    "paper": "#ead9b9", "cream": "#f7f0e3", "orange": "#d66b2c",
    "gold": "#e5b75b", "red": "#9d3329", "grey": "#9a938b",
    "darkgrey": "#514c48", "white": "#fffaf0"
}
FONT_SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
FONT_SERIF_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
HEADERS = {"User-Agent": "GITHUB-AI-STUDIO Eiffel Tower documentary/1.0 (https://github.com/FRFR-FR/GITHUB-AI-STUDIO-)"}

SCENES = [
 {"title":"THE IRON IDEA","subtitle":"A monument built for a fair. A symbol that outlived it.","stat":"300 m","label":"THE ORIGINAL DESIGN HEIGHT","kind":"tower","art":"tower","narration":"In 1889, Paris unveiled a structure that seemed almost impossible: a three-hundred-metre iron tower. It was built for a world's fair, but its story began years earlier with a question about how high engineering could reach."},
 {"title":"A CENTURY AFTER REVOLUTION","subtitle":"France prepared an exhibition to celebrate one hundred years since 1789.","stat":"1789 → 1889","label":"A CENTURY OF CHANGE","kind":"fair","art":"fair","narration":"The 1889 Exposition Universelle marked the centenary of the French Revolution. Paris wanted a spectacular centrepiece—something that could express a new age of industry, invention and ambition."},
 {"title":"THE THOUSAND-FOOT QUESTION","subtitle":"Could iron reach a height no one had built before?","stat":"984 ft","label":"THE 300-METRE AMBITION","kind":"blueprint","art":"blueprint","narration":"The challenge was bold: imagine a tower roughly a thousand feet tall. Engineers had worked with iron bridges and viaducts. Now they would apply that knowledge to a structure on a completely different scale."},
 {"title":"TWO ENGINEERS, ONE BOLD SKETCH","subtitle":"Émile Nouguier and Maurice Koechlin developed the first concept in 1884.","stat":"06 JUN 1884","label":"KOECHLIN'S DATED SKETCH","kind":"engineers","art":"engineers","narration":"In May 1884, Émile Nouguier and Maurice Koechlin, engineers at Eiffel's company, explored the idea. Koechlin's surviving sketch, dated the sixth of June, showed a vast metal pylon inspired by the piers of bridges."},
 {"title":"THE DESIGN FINDS ITS FORM","subtitle":"Architect Stephen Sauvestre refined the appearance of the engineering proposal.","stat":"1884","label":"ENGINEERING MEETS ARCHITECTURE","kind":"architect","art":"arches","narration":"Architect Stephen Sauvestre was brought in to refine the proposal. His contribution helped give the engineers' framework a more considered architectural form, including the great arches and platforms that would define its silhouette."},
 {"title":"EIFFEL TAKES THE CHALLENGE","subtitle":"Gustave Eiffel's company developed and built the structure that would bear his name.","stat":"GUSTAVE EIFFEL","label":"ENGINEER · ENTREPRENEUR","kind":"eiffel","art":"eiffel","archive":"Gustave Eiffel 1888 Nadar.jpg","narration":"The project became inseparable from Gustave Eiffel. His engineering company took the design into production, drawing on experience gained from major metal bridges and complex iron structures."},
 {"title":"A FRAME, NOT A SOLID MASS","subtitle":"Four curved legs, a tapering lattice and a structure shaped by the forces of wind.","stat":"4 PILLARS","label":"A SQUARE PLAN AT THE BASE","kind":"structure","art":"tower","narration":"The tower was not a solid column. Four huge curved legs rose from a square footprint and narrowed toward the summit. Its open iron lattice gave it strength without the weight of a solid wall."},
 {"title":"PARIS: THE BUILDING SITE","subtitle":"The Champ de Mars became the stage for the 1889 Exposition Universelle.","stat":"PARIS · 7TH","label":"CHAMP DE MARS","kind":"map","art":"map","narration":"The chosen site was the Champ de Mars, beside the Seine and opposite the Trocadéro. This modern OpenStreetMap view locates the historic exhibition district; the Tower itself rose at the centre of the fairgrounds."},
 {"title":"GROUNDWORK","subtitle":"Construction began on 26 January 1887. The foundations came first.","stat":"26 JAN 1887","label":"WORKS BEGAN","kind":"foundations","art":"caisson","archive":"Louis-Émile Durandelle, Placement of the Caissons, Eiffel Tower, Paris, April 1887.jpg","narration":"Work began on the twenty-sixth of January 1887. The foundations had to carry four enormous supports. On the Seine-facing side, builders used watertight metal caissons and compressed air to work below the water level."},
 {"title":"THE FOUR PIERS RISE","subtitle":"The metal assembly of the four great supports began on 1 July 1887.","stat":"01 JUL 1887","label":"PIER ASSEMBLY BEGAN","kind":"piers","art":"tower30","archive":"Champ de Mars avant construction Tour Eiffel.jpg","narration":"By the first of July, the assembly of the four piers was under way. The legs rose from separate foundations, supported by temporary scaffolding and carefully adjusted as the structure climbed."},
 {"title":"MADE BEFORE IT ARRIVED","subtitle":"Iron members were prepared and checked in Eiffel's workshops at Levallois-Perret.","stat":"5,300","label":"WORKSHOP DRAWINGS","kind":"factory","art":"factory","narration":"The tower was largely prefabricated. At the workshops in Levallois-Perret, iron pieces were calculated, drawn, cut, drilled and preassembled before being transported to the Champ de Mars."},
 {"title":"18,038 PARTS","subtitle":"Thousands of individually designed metal pieces formed one precise structure.","stat":"18,038","label":"METAL PARTS","kind":"parts","art":"parts","narration":"The finished structure used eighteen thousand and thirty-eight metal parts. Every member had a defined place. Accuracy in the workshop was essential because the pieces had to meet correctly hundreds of metres above the ground."},
 {"title":"RIVET BY RIVET","subtitle":"About two and a half million rivets locked the iron members together.","stat":"2,500,000","label":"RIVETS USED","kind":"rivets","art":"rivets","narration":"The joints were secured with approximately two and a half million rivets. A typical rivet team had four jobs: heat the rivet, hold it in place, shape the head and drive it tight with a hammer."},
 {"title":"A WORKSITE IN THE SKY","subtitle":"Steam cranes climbed with the tower as 150 to 300 workers assembled it on site.","stat":"150–300","label":"WORKERS ON SITE","kind":"workers","art":"crane","archive":"Decauville railway on the construction site of the Eiffel Tower.jpg","narration":"Between one hundred and fifty and three hundred workers were on the construction site. Small steam cranes moved upward with the growing structure, lifting prefabricated sections into position."},
 {"title":"THE FIRST PLATFORM","subtitle":"The first floor was achieved on 1 April 1888.","stat":"01 APR 1888","label":"FIRST FLOOR ACHIEVED","kind":"firstfloor","art":"tower60","archive":"Louis-Emile Durandelle, The Eiffel Tower - State of the Construction, 1888.jpg","narration":"On the first of April 1888, the first floor was achieved. The four legs were now tied together by a major horizontal platform, giving the rising tower a recognisable shape."},
 {"title":"THE SECOND LEVEL","subtitle":"The second platform was reached on 14 August 1888.","stat":"14 AUG 1888","label":"SECOND FLOOR ACHIEVED","kind":"secondfloor","art":"tower80","narration":"By the fourteenth of August 1888, the second platform had been reached. Above it, the remaining structure narrowed dramatically as the builders approached the summit."},
 {"title":"THE SUMMIT TAKES SHAPE","subtitle":"The metal assembly was completed on 31 March 1889.","stat":"31 MAR 1889","label":"STRUCTURE COMPLETED","kind":"summit","art":"tower100","archive":"Louis-Emile Durandelle, The Eiffel Tower - State of the Construction, 1888-B&W5ctr.jpg","narration":"On the thirty-first of March 1889, the tower's metal assembly was complete—two years, two months and five days after work began. Interior fittings and finishing work would continue before the public opening."},
 {"title":"THE FAIR OPENS","subtitle":"The Tower opened to the public on 15 May 1889, at the heart of the World's Fair.","stat":"1,953,122","label":"TOWER VISITS DURING THE 1889 FAIR","kind":"opening","art":"fairgate","narration":"The Exposition opened on the fifteenth of May. Almost two million people visited the Tower during the fair. Before the lifts were operating, visitors climbed the stairs to experience the extraordinary view over Paris."},
 {"title":"IT WAS MEANT TO DISAPPEAR","subtitle":"A 20-year concession made its future uncertain. Science and wireless telegraphy helped save it.","stat":"1898","label":"WIRELESS TEST · TOWER TO PANTHÉON","kind":"radio","art":"radio","narration":"The Tower was originally intended to stand for only twenty years. Eiffel promoted scientific uses for it. In 1898, Eugène Ducretet carried out wireless telegraphy trials between the Tower and the Panthéon, four kilometres away."},
 {"title":"A TEMPORARY GIANT. A PERMANENT SYMBOL.","subtitle":"A fairground experiment became the defining silhouette of Paris.","stat":"2 YEARS · 2 MONTHS · 5 DAYS","label":"CONSTRUCTION DURATION","kind":"legacy","art":"tower100","narration":"The Eiffel Tower began as a bold answer to an exhibition brief. Its speed of construction, engineering precision and later scientific uses secured its future. What was meant to be temporary became one of the world's most recognised landmarks."}
]

def font(size, face="sans"):
    path = {"sans":FONT_SANS, "bold":FONT_BOLD, "serif":FONT_SERIF, "serifbold":FONT_SERIF_BOLD}.get(face, FONT_SANS)
    try: return ImageFont.truetype(path, size=size)
    except Exception: return ImageFont.load_default()

def wrap_lines(draw, text, fnt, max_width):
    words = text.split()
    lines, line = [], ""
    for word in words:
        candidate = (line + " " + word).strip()
        if line and draw.textbbox((0,0), candidate, font=fnt)[2] > max_width:
            lines.append(line); line = word
        else: line = candidate
    if line: lines.append(line)
    return lines

def text_block(draw, xy, text, size, fill, max_width, face="sans", spacing=10, stroke_width=0, stroke_fill=None):
    fnt = font(size, face)
    x, y = xy
    for line in wrap_lines(draw, text, fnt, max_width):
        draw.text((x,y), line, font=fnt, fill=fill, spacing=spacing, stroke_width=stroke_width, stroke_fill=stroke_fill)
        y += size + spacing
    return y

def cubic(p0,p1,p2,p3,t):
    u=1-t
    return (u**3*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t**3*p3[0],
            u**3*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t**3*p3[1])

def draw_tower(draw, box, progress=1.0, color=None, width=5, detail=True):
    x0,y0,x1,y1=box; cx=(x0+x1)/2; base=y1; top=y0
    h=base-top; bw=x1-x0
    c=color or PALETTE["gold"]
    p=max(.05,min(1.0,progress))
    left=[]; right=[]
    for i in range(81):
        t=(i/80)*p
        yy=base-h*t
        half=(bw*.47)*(1-t)**1.55 + bw*.025
        left.append((cx-half,yy)); right.append((cx+half,yy))
    draw.line(left, fill=c, width=width, joint="curve")
    draw.line(right, fill=c, width=width, joint="curve")
    if len(left)>2:
        draw.line([left[0],right[0]], fill=c, width=width)
        draw.line([left[-1],right[-1]], fill=c, width=max(2,width-1))
    rows=max(3,int(18*p))
    prev_l=prev_r=None
    for j in range(1,rows+1):
        t=min(p,j/18)
        yy=base-h*t
        half=(bw*.47)*(1-t)**1.55 + bw*.025
        l=(cx-half,yy); r=(cx+half,yy)
        draw.line([l,r],fill=c,width=max(1,width-2))
        if prev_l and detail:
            draw.line([prev_l,r],fill=c,width=max(1,width-3))
            draw.line([prev_r,l],fill=c,width=max(1,width-3))
        prev_l,prev_r=l,r
    for t in [.22,.48,.70,.88]:
        if t<p:
            yy=base-h*t
            half=(bw*.47)*(1-t)**1.55+bw*.025
            draw.line([(cx-half,yy),(cx+half,yy)],fill=PALETTE["orange"],width=max(2,width-1))
    if p>.92:
        draw.rectangle((cx-12,top-15,cx+12,top+8),outline=c,width=3)
        draw.line((cx,top-45,cx,top-14),fill=c,width=3)
    return

def draw_arrow(draw, start, end, color=None, width=5):
    color=color or PALETTE["orange"]
    draw.line([start,end],fill=color,width=width)
    ang=math.atan2(end[1]-start[1],end[0]-start[0])
    size=18
    p1=(end[0]-size*math.cos(ang-.45),end[1]-size*math.sin(ang-.45))
    p2=(end[0]-size*math.cos(ang+.45),end[1]-size*math.sin(ang+.45))
    draw.polygon([end,p1,p2],fill=color)

def draw_rivet(draw, cx, cy, r=28, fill=None):
    fill=fill or PALETTE["orange"]
    draw.ellipse((cx-r,cy-r,cx+r,cy+r),fill=fill,outline=PALETTE["cream"],width=3)
    draw.ellipse((cx-r*.48,cy-r*.48,cx+r*.48,cy+r*.48),outline=PALETTE["brown"],width=3)
    draw.line((cx-r*.34,cy-r*.25,cx+r*.3,cy+r*.25),fill=PALETTE["gold"],width=3)

def draw_crane(draw, x, y, scale=1.0):
    col=PALETTE["gold"]
    def pt(a,b): return (int(x+a*scale),int(y+b*scale))
    draw.line([pt(-170,80),pt(130,-120),pt(190,-120)],fill=col,width=max(2,int(7*scale)))
    draw.line([pt(130,-120),pt(130,100)],fill=col,width=max(2,int(5*scale)))
    draw.line([pt(-130,80),pt(-130,210),pt(100,210)],fill=col,width=max(2,int(7*scale)))
    draw.line([pt(130,-120),pt(190,-120),pt(190,-80)],fill=col,width=max(2,int(4*scale)))
    draw.line([pt(190,-80),pt(190,50)],fill=PALETTE["orange"],width=max(2,int(4*scale)))
    draw.rectangle((pt(145,50)[0],pt(145,50)[1],pt(235,95)[0],pt(235,95)[1]),outline=col,width=4)
    draw.line([pt(-130,210),pt(-165,255)],fill=col,width=5)
    draw.line([pt(100,210),pt(140,255)],fill=col,width=5)

def blend_warm(photo):
    image=ImageOps.grayscale(photo).convert("RGB")
    tint=Image.new("RGB",image.size,(205,174,136))
    return Image.blend(image,tint,.22)

def commons_image(title, session):
    api="https://commons.wikimedia.org/w/api.php"
    params={"action":"query","titles":"File:"+title,"prop":"imageinfo","iiprop":"url|extmetadata","iiurlwidth":"1500","format":"json"}
    response=session.get(api,params=params,headers=HEADERS,timeout=35)
    response.raise_for_status()
    pages=response.json().get("query",{}).get("pages",{})
    page=next(iter(pages.values()))
    if "missing" in page or not page.get("imageinfo"): return None
    info=page["imageinfo"][0]
    ext=info.get("extmetadata",{})
    lic=re.sub("<[^>]+>","",ext.get("LicenseShortName",{}).get("value","Unknown")).strip()
    accepted=("public domain" in lic.lower() or "cc-pd" in lic.lower() or "cc0" in lic.lower() or "cc by" in lic.lower() or "creative commons attribution" in lic.lower())
    if not accepted: return None
    url=info.get("thumburl") or info.get("url")
    raw=session.get(url,headers=HEADERS,timeout=60)
    raw.raise_for_status()
    im=Image.open(io.BytesIO(raw.content)).convert("RGB")
    artist=re.sub("<[^>]+>","",ext.get("Artist",{}).get("value","Unknown photographer")).strip()
    page_url="https://commons.wikimedia.org/wiki/File:"+requests.utils.quote(title.replace(" ","_"),safe="()_,.-")
    return {"image":im,"title":title,"license":lic,"artist":artist,"page":page_url,"url":url}

def fetch_archives():
    session=requests.Session()
    candidates=[
      "Gustave Eiffel 1888 Nadar.jpg",
      "Louis-Émile Durandelle, Placement of the Caissons, Eiffel Tower, Paris, April 1887.jpg",
      "Champ de Mars avant construction Tour Eiffel.jpg",
      "Decauville railway on the construction site of the Eiffel Tower.jpg",
      "Louis-Emile Durandelle, The Eiffel Tower - State of the Construction, 1888.jpg",
      "Louis-Emile Durandelle, The Eiffel Tower - State of the Construction, 1888-B&W5ctr.jpg"
    ]
    found={}
    for name in candidates:
        try:
            item=commons_image(name,session)
            if item: found[name]=item
            print("Archive:",name,"=>",item["license"] if item else "not fetched / licence not accepted",flush=True)
        except Exception as exc:
            print("Archive skipped:",name,str(exc)[:180],flush=True)
        time.sleep(.25)
    if not found:
        raise RuntimeError("No verifiably reusable archival image could be fetched from Wikimedia Commons.")
    return found

def lonlat_world_px(lon,lat,zoom):
    n=2**zoom
    x=(lon+180.0)/360.0*n*256
    lat_rad=math.radians(lat)
    y=(1-math.asinh(math.tan(lat_rad))/math.pi)/2*n*256
    return x,y

def fetch_osm_map():
    zoom=15
    center=(2.2945,48.8584)
    cx,cy=lonlat_world_px(center[0],center[1],zoom)
    width,height=1024,768
    left=cx-width/2; top=cy-height/2
    x0=math.floor(left/256); y0=math.floor(top/256)
    mosaic=Image.new("RGB",(5*256,4*256),(235,231,221))
    session=requests.Session()
    for yy in range(4):
        for xx in range(5):
            url="https://tile.openstreetmap.org/%d/%d/%d.png"%(zoom,x0+xx,y0+yy)
            res=session.get(url,headers=HEADERS,timeout=35)
            res.raise_for_status()
            tile=Image.open(io.BytesIO(res.content)).convert("RGB")
            mosaic.paste(tile,(xx*256,yy*256))
            time.sleep(.12)
    crop=mosaic.crop((int(left-x0*256),int(top-y0*256),int(left-x0*256)+width,int(top-y0*256)+height))
    draw=ImageDraw.Draw(crop,"RGBA")
    places=[
      ("TROCADERO",2.2876,48.8626),
      ("EIFFEL TOWER",2.2945,48.8584),
      ("ECOLE MILITAIRE",2.3050,48.8539)
    ]
    points=[]
    for label,lon,lat in places:
        wx,wy=lonlat_world_px(lon,lat,zoom)
        points.append((wx-left,wy-top))
    draw.line(points,fill=(214,107,44,255),width=8,joint="curve")
    for i,((label,_,_),point) in enumerate(zip(places,points),1):
        x,y=point
        r=12
        draw.ellipse((x-r-3,y-r-3,x+r+3,y+r+3),fill=(255,250,240,255))
        draw.ellipse((x-r,y-r,x+r,y+r),fill=(157,51,41,255),outline=(255,250,240,255),width=3)
        lx=min(max(10,x+18),width-230); ly=min(max(8,y-45),height-40)
        draw.rounded_rectangle((lx,ly,lx+205,ly+36),radius=5,fill=(25,18,15,220),outline=(214,107,44,255),width=2)
        draw.text((lx+9,ly+8),str(i)+"  "+label,font=font(16,"bold"),fill=PALETTE["white"])
    draw.rounded_rectangle((18,height-54,610,height-14),radius=5,fill=(25,18,15,220))
    draw.text((31,height-45),"© OpenStreetMap contributors · modern street map",font=font(15,"sans"),fill=PALETTE["cream"])
    return crop

def bg_layer(scene,index):
    im=Image.new("RGB",(W,H))
    pix=im.load()
    c1=(30,20,16); c2=(73,43,30)
    for y in range(H):
        ty=y/(H-1)
        for x in range(W):
            tx=x/(W-1)
            edge=min(1,abs(tx-.5)*1.15+abs(ty-.48)*.75)
            t=min(1,max(0,.25+.48*ty+.22*tx))
            base=[int(c1[i]*(1-t)+c2[i]*t) for i in range(3)]
            shade=int(12*edge)
            pix[x,y]=(max(0,base[0]-shade),max(0,base[1]-shade),max(0,base[2]-shade))
    draw=ImageDraw.Draw(im,"RGBA")
    draw.rectangle((28,28,W-28,H-28),outline=(234,217,185,90),width=2)
    draw.rectangle((39,39,W-39,H-39),outline=(214,107,44,55),width=1)
    # A faint, decorative tower watermark is intentionally low contrast.
    watermark=Image.new("RGBA",(W,H),(0,0,0,0))
    wd=ImageDraw.Draw(watermark)
    draw_tower(wd,(850,75,1220,660),1.0,(231,183,91,34),5,True)
    im=Image.alpha_composite(im.convert("RGBA"),watermark).convert("RGB")
    draw=ImageDraw.Draw(im)
    draw.text((70,44),"ENGINEERING HISTORY  /  PARIS",font=font(16,"bold"),fill=PALETTE["gold"])
    draw.text((W-180,44),"%02d / 20"%(index+1),font=font(16,"bold"),fill=PALETTE["cream"])
    return im

def draw_photo_card(layer, record, box, caption):
    if not record: return False
    draw=ImageDraw.Draw(layer,"RGBA")
    x0,y0,x1,y1=box
    draw.rounded_rectangle((x0-12,y0-12,x1+12,y1+12),radius=10,fill=(15,11,9,235),outline=(229,183,91,255),width=4)
    photo=blend_warm(record["image"])
    photo=ImageOps.fit(photo,(x1-x0,y1-y0),method=Image.Resampling.LANCZOS,centering=(.5,.5))
    layer.alpha_composite(photo.convert("RGBA"),(x0,y0))
    draw=ImageDraw.Draw(layer,"RGBA")
    draw.rectangle((x0,y1-30,x1,y1),fill=(25,18,15,230))
    draw.text((x0+10,y1-25),caption[:55],font=font(13,"bold"),fill=PALETTE["cream"])
    return True

def hero_layer(scene,archives,map_image):
    layer=Image.new("RGBA",(W,H),(0,0,0,0))
    kind=scene["kind"]
    if kind=="map" and map_image:
        draw=ImageDraw.Draw(layer,"RGBA")
        draw.rounded_rectangle((112,112,1168,625),radius=10,fill=(15,12,10,240),outline=(229,183,91,255),width=4)
        m=ImageOps.fit(map_image,(1036,480),method=Image.Resampling.LANCZOS)
        layer.alpha_composite(m.convert("RGBA"),(122,122))
        draw=ImageDraw.Draw(layer,"RGBA")
        draw.rectangle((122,582,1158,602),fill=(25,18,15,220))
        draw.text((140,585),"THE CHAMP DE MARS  ·  SITE OF THE 1889 EXPOSITION",font=font(14,"bold"),fill=PALETTE["cream"])
    else:
        archive=archives.get(scene.get("archive",""))
        if archive:
            caption=("ARCHIVAL IMAGE  ·  "+archive["artist"])[:55]
            draw_photo_card(layer,archive,(710,130,1125,585),caption)
        else:
            draw=ImageDraw.Draw(layer,"RGBA")
            col=PALETTE["gold"]
            if kind in ("eiffel","legacy","structure","summit","opening"):
                draw_tower(draw,(735,110,1135,630),1.0,col,6,True)
                draw.text((760,635),"THE 300-METRE TOWER",font=font(14,"bold"),fill=PALETTE["cream"])
            elif kind in ("foundations","piers"):
                draw_tower(draw,(760,250,1135,630),.42,col,7,True)
                draw.rectangle((750,610,1145,650),outline=PALETTE["orange"],width=4)
                draw.text((792,660),"FOUR SEPARATE FOUNDATIONS",font=font(14,"bold"),fill=PALETTE["cream"])
            elif kind in ("firstfloor","secondfloor"):
                p=.62 if kind=="firstfloor" else .82
                draw_tower(draw,(760,100,1135,630),p,col,7,True)
            elif kind=="radio":
                draw_tower(draw,(900,150,1130,630),1.0,col,5,True)
                for radius in (65,100,140):
                    draw.arc((905-radius,145-radius,905+radius,145+radius),205,330,fill=PALETTE["orange"],width=5)
            else:
                draw_tower(draw,(750,115,1140,625),1.0,col,6,True)
    # floating label tag
    d=ImageDraw.Draw(layer,"RGBA")
    d.rounded_rectangle((700,82,1150,115),radius=5,fill=(25,18,15,225),outline=(214,107,44,255),width=2)
    d.text((716,90),scene["kind"].upper().replace("_"," ")+"  /  VISUAL STUDY",font=font(14,"bold"),fill=PALETTE["cream"])
    return layer

def diagram_layer(scene,index):
    layer=Image.new("RGBA",(W,H),(0,0,0,0))
    d=ImageDraw.Draw(layer,"RGBA")
    kind=scene["art"]
    gold=PALETTE["gold"]; orange=PALETTE["orange"]; cream=PALETTE["cream"]
    # Technical panel with a different drawing in every scene.
    d.rounded_rectangle((78,390,570,620),radius=9,fill=(16,12,10,175),outline=(214,107,44,210),width=2)
    if kind in ("tower","tower30","tower60","tower80","tower100"):
        p={"tower":1.0,"tower30":.3,"tower60":.6,"tower80":.8,"tower100":1.0}[kind]
        draw_tower(d,(255,405,410,605),p,gold,4,True)
        d.text((98,408),"LATTICE STRUCTURE",font=font(16,"bold"),fill=cream)
        d.line((105,450,220,450),fill=orange,width=3)
        d.text((98,470),"LOAD PATH  /  FOUR LEGS",font=font(13,"bold"),fill=gold)
    elif kind=="engineers":
        for x,label in [(130,"NOUGUIER"),(360,"KOECHLIN")]:
            d.rectangle((x,485,x+150,535),outline=gold,width=3)
            d.line((x+15,485,x+35,450,x+125,450,x+140,485),fill=cream,width=4)
            d.ellipse((x+58,420,x+92,454),outline=orange,width=4)
            d.line((x+76,454,x+76,484),fill=cream,width=5)
            d.text((x+5,550),label,font=font(15,"bold"),fill=cream)
        draw_arrow(d,(278,458),(330,458),orange,4)
    elif kind=="fair":
        d.polygon([(110,540),(110,485),(175,430),(240,485),(240,540)],outline=gold,fill=(214,107,44,25))
        d.rectangle((130,495,220,540),outline=cream,width=4)
        d.arc((285,410,515,620),180,360,fill=gold,width=7)
        for x in range(315,500,36):
            d.ellipse((x,560,x+13,573),fill=orange)
        d.text((105,575),"EXPOSITION GATE",font=font(13,"bold"),fill=cream)
    elif kind=="blueprint":
        pts=[(115,590),(205,425),(295,590)]
        d.line(pts,fill=gold,width=5)
        d.line((160,505,250,505),fill=orange,width=3)
        d.line((185,465,230,550),fill=cream,width=2)
        d.line((220,465,175,550),fill=cream,width=2)
        d.text((340,450),"300 m",font=font(35,"serifbold"),fill=gold)
        d.text((340,500),"TARGET HEIGHT",font=font(13,"bold"),fill=cream)
    elif kind=="arches":
        d.arc((105,430,310,630),180,360,fill=gold,width=10)
        d.arc((310,430,515,630),180,360,fill=orange,width=10)
        d.line((100,535,520,535),fill=cream,width=3)
        d.text((135,568),"FORM  /  FUNCTION  /  BALANCE",font=font(13,"bold"),fill=cream)
    elif kind=="caisson":
        d.rectangle((120,465,505,590),outline=gold,width=5)
        d.line((120,500,505,500),fill=orange,width=3)
        d.rectangle((170,520,455,570),outline=cream,width=3)
        d.line((312,420,312,520),fill=orange,width=4)
        d.polygon([(300,505),(324,505),(312,520)],fill=orange)
        d.text((140,435),"COMPRESSED-AIR CAISSON",font=font(15,"bold"),fill=cream)
    elif kind=="factory":
        d.rectangle((110,495,525,590),outline=gold,width=4)
        d.polygon([(110,495),(180,445),(250,495),(340,445),(420,495)],outline=gold,fill=(214,107,44,25))
        for x in (160,265,370,460):
            d.rectangle((x,525,x+35,568),outline=cream,width=3)
        d.rectangle((425,430,455,495),outline=orange,width=4)
        d.text((125,575),"LEVallOIS-PERRET WORKSHOPS".upper(),font=font(13,"bold"),fill=cream)
    elif kind=="parts":
        d.rectangle((120,475,500,530),outline=gold,width=5)
        for x in range(155,490,72):
            d.ellipse((x,492,x+15,507),outline=orange,width=3)
        d.line((120,555,500,555),fill=cream,width=2)
        d.line((120,545,120,565),fill=cream,width=2); d.line((500,545,500,565),fill=cream,width=2)
        d.text((180,575),"PRECISELY DRILLED MEMBERS",font=font(13,"bold"),fill=cream)
    elif kind=="rivets":
        draw_rivet(d,190,510,43)
        draw_rivet(d,330,510,43,PALETTE["red"])
        draw_rivet(d,470,510,43)
        d.line((100,585,540,585),fill=orange,width=3)
    elif kind=="crane":
        draw_crane(d,315,500,.86)
        d.text((105,580),"STEAM CRANE  /  LIFTING A BEAM",font=font(13,"bold"),fill=cream)
    elif kind=="radio":
        draw_tower(d,(150,450,265,610),1,gold,4,True)
        for r in (55,85,115):
            d.arc((220-r,430-r,220+r,430+r),205,335,fill=orange,width=4)
        d.text((345,480),"WIRELESS",font=font(23,"serifbold"),fill=cream)
        d.text((345,518),"TELEGRAPHY",font=font(19,"serifbold"),fill=gold)
    else:
        draw_tower(d,(245,410,420,605),1,gold,4,True)
        d.text((100,575),"IRON  /  ENGINEERING  /  AMBITION",font=font(12,"bold"),fill=cream)
    return layer

def title_layer(scene,index):
    layer=Image.new("RGBA",(W,H),(0,0,0,0))
    d=ImageDraw.Draw(layer,"RGBA")
    d.rounded_rectangle((66,82,670,340),radius=9,fill=(16,12,10,165),outline=(229,183,91,115),width=2)
    d.text((92,103),"CHAPTER %02d"%(index+1),font=font(16,"bold"),fill=PALETTE["orange"])
    y=text_block(d,(90,146),scene["title"],55,PALETTE["cream"],540,"serifbold",7,1,PALETTE["ink"])
    text_block(d,(94,y+12),scene["subtitle"],21,PALETTE["paper"],535,"sans",7)
    return layer

def metric_layer(scene,index):
    layer=Image.new("RGBA",(W,H),(0,0,0,0))
    d=ImageDraw.Draw(layer,"RGBA")
    d.rounded_rectangle((850,135,1195,300),radius=12,fill=(17,12,10,225),outline=(214,107,44,255),width=4)
    stat=scene["stat"]
    fnt=font(53 if len(stat)<17 else 35,"serifbold")
    bbox=d.textbbox((0,0),stat,font=fnt)
    while bbox[2]-bbox[0]>315 and fnt.size>24:
        fnt=font(fnt.size-2,"serifbold"); bbox=d.textbbox((0,0),stat,font=fnt)
    d.text((870,155),stat,font=fnt,fill=PALETTE["gold"],stroke_width=1,stroke_fill=PALETTE["ink"])
    text_block(d,(875,232),scene["label"],14,PALETTE["cream"],290,"bold",4)
    return layer

def accents_layer(scene,index):
    layer=Image.new("RGBA",(W,H),(0,0,0,0))
    d=ImageDraw.Draw(layer,"RGBA")
    # Orange timeline, red milestone and fine editorial markers.
    d.line((90,660,1190,660),fill=(214,107,44,220),width=3)
    years=[("1884",150),("1887",460),("1888",770),("1889",1080)]
    for year,x in years:
        d.ellipse((x-7,653,x+7,667),fill=PALETTE["red"],outline=PALETTE["cream"],width=2)
        d.text((x-24,675),year,font=font(14,"bold"),fill=PALETTE["paper"])
    d.text((88,625),"THE LONG ARC OF AN IDEA",font=font(13,"bold"),fill=PALETTE["gold"])
    # A different moving guide/marker pattern per scene.
    y=370+(index%4)*30
    x=620+(index%3)*38
    draw_arrow(d,(x,y),(x+110,y-35 if index%2 else y+35),PALETTE["orange"],4)
    for j in range(3):
        d.ellipse((930+j*32,365,942+j*32,377),fill=PALETTE["red"] if j==index%3 else PALETTE["gold"])
    d.text((965,393),"DETAIL  /  MOTION  /  SCALE",font=font(11,"bold"),fill=PALETTE["cream"])
    return layer

def smooth(t):
    t=max(0.0,min(1.0,t))
    return t*t*(3-2*t)

CAMERA=[(0.0,640,360,100),(1.4,980,170,137),(3.35,650,355,148),(5.45,305,555,132),(7.2,985,565,120),(8.8,640,360,100)]
def camera_state(t):
    for i in range(len(CAMERA)-1):
        a,b=CAMERA[i],CAMERA[i+1]
        if a[0]<=t<=b[0]:
            q=smooth((t-a[0])/(b[0]-a[0]))
            fx=a[1]+(b[1]-a[1])*q; fy=a[2]+(b[2]-a[2])*q; z=a[3]+(b[3]-a[3])*q
            return (-(fx-W/2)*z/100,-(fy-H/2)*z/100,z)
    return (0,0,100)

def layer_state(layer_index,t):
    cx,cy,cz=camera_state(t)
    if layer_index==0:
        ox=oy=0; local_scale=100; opacity=100
    elif layer_index==1:
        q=smooth(t/1.35); ox=150*(1-q); oy=0; local_scale=95+5*q; opacity=100*q
    elif layer_index==2:
        q=smooth(t/1.8); ox=-135*(1-q); oy=75*(1-q); local_scale=91+9*q; opacity=100*q
    elif layer_index==3:
        q=smooth(t/.95); ox=-100*(1-q); oy=-32*(1-q); local_scale=100; opacity=100*q
    elif layer_index==4:
        q=smooth(t/1.5); ox=70*(1-q); oy=-85*(1-q); local_scale=88+12*q; opacity=100*q
    else:
        q=smooth(t/1.15); ox=0; oy=110*(1-q); local_scale=100; opacity=86*q
    scale=cz*local_scale/100
    return (cx+ox,cy+oy,scale,opacity)

KEY_TIMES=sorted(set([x[0] for x in CAMERA]+[.7,.95,1.15,1.35,1.5,1.8]))
def make_keyframes(layer_index):
    out=[]
    for t in KEY_TIMES:
        x,y,s,o=layer_state(layer_index,t)
        out.append({"time":round(t,4),"x":round(x,3),"y":round(y,3),"scale":round(s,3),"opacity":round(o,2),"rotation":0,"interpolation":"ease-in-out"})
    return out

def transform_layer(layer, x,y,scale,opacity):
    scale=max(.01,scale/100.0)
    cx,cy=W/2,H/2
    affine=(1/scale,0,cx-(cx+x)/scale,0,1/scale,cy-(cy+y)/scale)
    out=layer.transform((W,H),Image.Transform.AFFINE,affine,resample=Image.Resampling.BICUBIC)
    if opacity<99.99:
        alpha=out.getchannel("A").point(lambda a:int(a*max(0,min(100,opacity))/100))
        out.putalpha(alpha)
    return out

def make_narration():
    return "\n\n".join(s["narration"] for s in SCENES)+"\n"

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--output-dir",default="dist/eiffel-tower")
    args=parser.parse_args()
    out=Path(args.output_dir); media_dir=out/"media"; out.mkdir(parents=True,exist_ok=True); media_dir.mkdir(parents=True,exist_ok=True)
    print("Fetching licensed historical images...",flush=True)
    archives=fetch_archives()
    print("Fetching real OpenStreetMap tiles...",flush=True)
    map_image=fetch_osm_map()
    manifest=[]; project_assets=[]; clips=[]; scene_layers=[]; asset_counter=0
    layer_names=["backdrop","hero-art","technical-diagram","title-and-subtitle","key-figure","motion-accents"]
    track_ids=["V1","V2","V3","V4","V5","V6"]
    tracks=[{"id":tid,"name":tid+" · "+name,"kind":"video","hidden":False,"locked":False,"muted":False} for tid,name in zip(track_ids,layer_names)]
    now=datetime.now(timezone.utc).isoformat()
    project={"id":"eiffel-tower-documentary-2026","name":"The Eiffel Tower — How an Idea Became an Icon","schemaVersion":2,
      "settings":{"width":W,"height":H,"fps":FPS,"sampleRate":48000,"duration":180,"background":PALETTE["ink"]},
      "tracks":tracks,"clips":[],"markers":[],"assets":[],"createdAt":now,"updatedAt":now}
    all_scene_composites=[]
    for i,scene in enumerate(SCENES):
        layers=[
          bg_layer(scene,i).convert("RGBA"),
          hero_layer(scene,archives,map_image),
          diagram_layer(scene,i),
          title_layer(scene,i),
          metric_layer(scene,i),
          accents_layer(scene,i)
        ]
        scene_paths=[]
        composite=Image.new("RGBA",(W,H),(0,0,0,0))
        for j,layer in enumerate(layers):
            composite.alpha_composite(layer)
            asset_counter+=1
            ext="jpg" if j==0 else "png"
            filename="%02d-%s-%s.%s"%(i+1,re.sub(r"[^a-z0-9]+","-",scene["kind"].lower()).strip("-"),layer_names[j].replace(" ","-"),ext)
            path=media_dir/filename
            if j==0: layer.convert("RGB").save(path,"JPEG",quality=88,optimize=True)
            else: layer.save(path,"PNG",optimize=True)
            data=path.read_bytes(); sha=hashlib.sha256(data).hexdigest()
            aid="asset-%03d"%asset_counter
            package_path="media/"+aid+"_"+filename
            asset={"id":aid,"name":filename,"type":"image","duration":SCENE_SECONDS,"mimeType":"image/jpeg" if ext=="jpg" else "image/png","packagePath":package_path}
            project_assets.append(asset)
            project["assets"].append({"id":aid,"name":filename,"type":"image","duration":SCENE_SECONDS,"mimeType":asset["mimeType"],"packagePath":package_path})
            clips.append({"id":"clip-%03d"%asset_counter,"assetId":aid,"name":"%02d · %s · %s"%(i+1,scene["title"],layer_names[j]),
              "trackId":track_ids[j],"kind":"image","start":i*SCENE_SECONDS,"duration":SCENE_SECONDS,"sourceIn":0,"speed":1,
              "opacity":100,"scale":100,"rotation":0,"x":0,"y":0,"gain":0,"pan":0,"mute":False,
              "keyframes":make_keyframes(j),"effects":[],"blendMode":"source-over","fit":"contain"})
            manifest.append({"asset_id":aid,"file":filename,"package_path":package_path,"sha256":sha,"size_bytes":len(data),
              "scene":i+1,"scene_title":scene["title"],"layer":layer_names[j],"usage":"Visible on the final timeline and included in the rendered scene.",
              "source":"Original editorial artwork created for this documentary" if j!=1 else ("OpenStreetMap / Wikimedia Commons archival image embedded in this layer" if scene["kind"] in ("map","eiffel","foundations","piers","workers","firstfloor","summit") else "Original illustration created for this documentary")})
            scene_paths.append(path)
        scene_layers.append(scene_paths)
        all_scene_composites.append(composite)
        print("Built scene %02d/20 with six imported image layers"%(i+1),flush=True)
    project["clips"]=clips
    used={c["assetId"] for c in clips}
    allids={a["id"] for a in project["assets"]}
    if len(project["assets"])<100 or used!=allids:
        raise RuntimeError("Asset coverage check failed: %d assets, %d used"%(len(allids),len(used)))
    project["markers"]=[{"id":"marker-%02d"%(i+1),"time":i*SCENE_SECONDS,"name":SCENES[i]["title"]} for i in range(20)]
    project_path=out/"project.json"
    project_path.write_text(json.dumps(project,indent=2,ensure_ascii=False),encoding="utf-8")
    (out/"assets_manifest.json").write_text(json.dumps(manifest,indent=2,ensure_ascii=False),encoding="utf-8")
    (out/"narration.txt").write_text(make_narration(),encoding="utf-8")
    sources=[
      "HISTORICAL FACTS — OFFICIAL EIFFEL TOWER SOURCES",
      "History, construction milestones, 18,038 parts, 2.5 million rivets, 7,300 tonnes of iron and workforce figures: https://www.toureiffel.paris/en/the-monument/history",
      "How the tower was invented; Émile Nouguier, Maurice Koechlin and the June 1884 sketch: https://www.toureiffel.paris/en/news/130-years/how-was-eiffel-tower-invented",
      "Construction method and prefabrication: https://www.toureiffel.paris/en/news/130-years/how-did-they-build-tower-so-quickly",
      "1889 Exposition dates, visitor figures and public opening: https://www.toureiffel.paris/en/the-monument/universal-exhibition",
      "Science, 20-year intended life and 1898 wireless telegraphy trial: https://www.toureiffel.paris/en/the-monument/eiffel-tower-and-science",
      "",
      "MAP",
      "Modern street-map tiles from OpenStreetMap contributors (© OpenStreetMap contributors). The map is a present-day locator for the Champ de Mars site, not an 1889 map. https://www.openstreetmap.org/copyright",
      "",
      "ARCHIVAL IMAGE SOURCES AND LICENCES"
    ]
    for rec in archives.values():
        sources.append("%s | Artist: %s | Licence: %s | %s"%(rec["title"],rec["artist"],rec["license"],rec["page"]))
    sources += ["","VISUALS","All additional diagram, lettering, tower studies, timeline graphics and motion overlays were drawn specifically for this documentary. No stock video or imported video clips are used.","The final video is silent; narration.txt contains the prepared voice-over script."]
    (out/"sources-and-credits.txt").write_text("\n".join(sources)+"\n",encoding="utf-8")
    storyboard={"title":project["name"],"duration_seconds":180,"fps":FPS,"resolution":"1280x720","scenes":[{"start":i*9,"duration":9,**s,"assets":6} for i,s in enumerate(SCENES)],"asset_count":len(project_assets),"all_assets_used":True,"video_clips":0,"map":"Modern OpenStreetMap tiles with orange locator line and red landmark pins"}
    (out/"storyboard.json").write_text(json.dumps(storyboard,indent=2,ensure_ascii=False),encoding="utf-8")
    # Render through a raw RGB pipe. Every frame is assembled from the exact same six
    # separately packaged layers used by the editable GITHUB Editor timeline.
    video_path=out/"eiffel-tower-documentary.mp4"
    cmd=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s:v",str(W)+"x"+str(H),"-r",str(FPS),"-i","-","-an","-c:v","libx264","-preset","veryfast","-crf","19","-pix_fmt","yuv420p","-movflags","+faststart",str(video_path)]
    proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
    try:
        frame_count=0
        for si,scene in enumerate(SCENES):
            layers=[]
            for path in scene_layers[si]:
                im=Image.open(path).convert("RGBA")
                layers.append(im)
            for fi in range(FRAMES_PER_SCENE):
                t=fi/FPS
                frame=Image.new("RGBA",(W,H),(0,0,0,255))
                for li,layer in enumerate(layers):
                    x,y,z,opacity=layer_state(li,t)
                    transformed=transform_layer(layer,x,y,z,opacity)
                    frame.alpha_composite(transformed)
                # brief dark-edge reveal between chapters without stopping the motion
                fade=min(1.0,smooth(t/.42),smooth((SCENE_SECONDS-t)/.42))
                if fade<.999:
                    black=Image.new("RGBA",(W,H),(0,0,0,255))
                    frame=Image.blend(black,frame,fade)
                proc.stdin.write(frame.convert("RGB").tobytes())
                frame_count+=1
            print("Rendered scene %02d/20 (%d frames total)"%(si+1,frame_count),flush=True)
        proc.stdin.close()
        ret=proc.wait()
        if ret!=0: raise RuntimeError("FFmpeg exited with status "+str(ret))
    except Exception:
        try: proc.stdin.close()
        except Exception: pass
        proc.kill(); proc.wait()
        raise
    expected=FPS*SCENE_SECONDS*len(SCENES)
    if frame_count!=expected: raise RuntimeError("Wrong frame count: %d != %d"%(frame_count,expected))
    probe=subprocess.run(["ffprobe","-v","error","-show_entries","format=duration,size","-show_entries","stream=codec_name,width,height,r_frame_rate","-of","json",str(video_path)],capture_output=True,text=True,check=True)
    probe_json=json.loads(probe.stdout)
    (out/"render_report.json").write_text(json.dumps({"duration_seconds":180,"fps":FPS,"resolution":[W,H],"frames":frame_count,
      "video_streams":1,"source_video_clips":0,"imported_image_assets":len(project_assets),"timeline_image_clips":len(clips),
      "all_assets_used":True,"map_source":"OpenStreetMap contributors","ffprobe":probe_json},indent=2),encoding="utf-8")
    # Native editor package: ZIP_STORED matches the editor's deliberately simple ZIP importer.
    zip_path=out/"eiffel-tower-editable-project.zip"
    with zipfile.ZipFile(zip_path,"w",compression=zipfile.ZIP_STORED) as zf:
        zf.write(project_path,"project.json")
        for asset in project["assets"]:
            zf.write(media_dir/asset["name"],asset["packagePath"])
        for extra in ("narration.txt","storyboard.json","assets_manifest.json","sources-and-credits.txt","render_report.json"):
            zf.write(out/extra,extra)
    # Thumbnail for the public project page.
    preview=all_scene_composites[-1].convert("RGB")
    preview.thumbnail((640,360))
    preview.save(out/"preview.jpg","JPEG",quality=84,optimize=True)
    print("COMPLETE: %d assets, %d timeline clips, %d frames, %s bytes"%(len(project_assets),len(clips),frame_count,video_path.stat().st_size),flush=True)

if __name__=="__main__":
    main()
