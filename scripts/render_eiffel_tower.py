#!/usr/bin/env python3
"""Build a documentary using ONLY distinct, externally sourced image files.

No generated artwork, no synthetic backgrounds, no drawn diagrams, no vector overlays,
no text rendered into frames. Every visible frame is a camera crop of one imported
Wikimedia Commons image. If 20 unique, licence-verified images cannot be retrieved,
the build fails instead of substituting generated or repeated artwork.
"""
from __future__ import annotations
import argparse, hashlib, html, json, math, re, subprocess, time, zipfile
from datetime import datetime, timezone
from pathlib import Path
import requests
from PIL import Image

W, H, FPS = 1280, 720, 24
SCENE_SECONDS = 9
FRAMES_PER_SCENE = FPS * SCENE_SECONDS
USER_AGENT = "GITHUB-AI-STUDIO-EiffelDocumentary/2.0 (https://github.com/FRFR-FR/GITHUB-AI-STUDIO-)"

SCENES = [
    {"title":"The Champ de Mars becomes the site","query":["Champ-de-Mars Exposition 1889 construction photograph","Champ de Mars Eiffel Tower construction 1887"],"narration":"In the late nineteenth century, Paris was preparing to celebrate a century since the French Revolution. The city was about to become the stage for an international exhibition of industry, invention and modern life."},
    {"title":"The 1889 World's Fair","query":["Exposition Universelle 1889 Paris photograph","Exposition universelle de 1889 Champ de Mars photographie"],"narration":"The Exposition Universelle of 1889 needed a centrepiece. The organisers wanted a monumental entrance and a structure that would announce France's industrial ambition to visitors from around the world."},
    {"title":"The 300-metre ambition","query":["Tour Eiffel 300 metres project historical illustration","Tour de 300 mètres Eiffel 1884 drawing"],"narration":"The proposed challenge was extraordinary: a metal tower around three hundred metres high. It would be far taller than any structure of its kind, and it demanded a new approach to engineering at a scale never attempted before."},
    {"title":"The first engineering concept","query":["Eiffel Tower original 1884 project Koechlin sketch","Tour Eiffel projet 1884 dessin"],"narration":"The idea emerged inside Eiffel's engineering company. Engineers Émile Nouguier and Maurice Koechlin developed an initial concept in 1884. Koechlin's surviving drawing shows the early thinking behind the great iron structure."},
    {"title":"Architecture refines the proposal","query":["Tour Eiffel project drawings 1884 1887","Eiffel Tower construction engineering drawings 1887"],"narration":"Architect Stephen Sauvestre refined the engineers' proposal. His work helped turn a stark engineering concept into the recognisable design, with arches and platforms that gave the tower a distinctive architectural character."},
    {"title":"Gustave Eiffel backs the project","query":["Gustave Eiffel portrait Nadar","Gustave Eiffel portrait photograph"],"narration":"Gustave Eiffel backed the proposal and his company took responsibility for developing and building it. The project drew on the firm's experience with iron bridges, large structures and precision metalwork."},
    {"title":"The site at Champ de Mars","query":["Champ de Mars Paris 1880s photograph","Champ de Mars Exposition 1889 historical photograph"],"narration":"The tower would rise on the Champ de Mars, a broad open space beside the Seine. The site was chosen to anchor the exhibition grounds and create a dramatic approach to the fair."},
    {"title":"Foundations below ground","query":["Tour Eiffel fondations caissons Durandelle 1887","Eiffel Tower foundation caissons 1887 photograph"],"narration":"Construction began in January 1887. The four enormous supports required carefully prepared foundations. On the side close to the river, builders used compressed-air caissons to work in difficult ground conditions."},
    {"title":"Four great piers","query":["Tour Eiffel montage pylones 1887 photographie","Eiffel Tower construction four piers 1887"],"narration":"The four great iron legs were assembled separately from their foundations. Temporary supports and scaffolding helped keep the rising structures aligned as the inclined piers climbed toward one another."},
    {"title":"The structure rises","query":["Tour Eiffel construction decembre 1887 photo","Eiffel Tower construction March 1888 photograph"],"narration":"The lower framework grew through 1887 and 1888. Each leg was a carefully engineered lattice, designed to carry loads while reducing unnecessary material and allowing the structure to withstand wind."},
    {"title":"Prepared in the workshops","query":["Eiffel Tower iron workshop Levallois Perret 1888","Ateliers Eiffel construction Tour Eiffel pieces"],"narration":"The tower was not assembled from rough metal improvised on site. Its parts were planned, drawn, manufactured and checked in workshops before being transported to the construction ground."},
    {"title":"Thousands of individual pieces","query":["Tour Eiffel construction metal pieces workshop historical","Eiffel Tower ironwork construction detail 1888"],"narration":"The finished structure used 18,038 metal parts. Thousands of separate components had to fit together accurately. The work demanded detailed drawings, exact drilling and careful control of every connection."},
    {"title":"Riveting the ironwork","query":["Tour Eiffel rivetage ouvriers 1888 photographie","Eiffel Tower riveters construction workers 1889"],"narration":"The iron members were joined with roughly two and a half million rivets. Riveting teams heated each rivet, placed it through aligned holes and hammered the ends into secure joints."},
    {"title":"A construction site in the sky","query":["Tour Eiffel chantier grues ouvriers 1888","Eiffel Tower construction crane workers historic photo"],"narration":"As the tower grew, cranes and lifting equipment moved with the structure. Workers handled heavy components high above the ground, following a carefully organised sequence of assembly."},
    {"title":"The first level","query":["Tour Eiffel premier étage construction avril 1888","Eiffel Tower first platform April 1888 photograph"],"narration":"The first floor was achieved in April 1888. The four legs were now tied together by a major platform, and the tower's outline had become unmistakable above the Champ de Mars."},
    {"title":"The second platform","query":["Tour Eiffel deuxième étage août 1888 construction photo","Eiffel Tower second platform 1888 photograph"],"narration":"The second platform was reached in August 1888. Above it, the structure narrowed sharply. The remaining work would take the builders into the final, more delicate section of the tower."},
    {"title":"The summit is completed","query":["Tour Eiffel mars 1889 construction sommet photographie","Eiffel Tower completion March 1889 historical photograph"],"narration":"The metal structure was completed on 31 March 1889, after two years, two months and five days of construction. The summit crowned a lattice structure assembled with extraordinary speed and precision."},
    {"title":"The fair welcomes visitors","query":["Tour Eiffel Exposition 1889 visiteurs photographie","Eiffel Tower 1889 fair visitors historic photograph"],"narration":"The tower became the defining attraction of the 1889 Exposition. Visitors came to see the structure and look out across Paris. During the fair, almost two million people visited it."},
    {"title":"Science gives it a future","query":["Tour Eiffel radio telegraphy 1898 Eiffel wireless photograph","Eiffel Tower scientific experiments wireless telegraphy historic"],"narration":"The tower's future was not guaranteed. It had originally been intended to stand for a limited period. Scientific experiments and wireless telegraphy later gave it practical value and helped secure its place in Paris."},
    {"title":"A permanent landmark","query":["Tour Eiffel Paris historical photograph 1900","Eiffel Tower Paris vintage photograph panorama"],"narration":"What began as a temporary exhibition project became a permanent landmark. The tower's engineering, scale and silhouette transformed it into one of the world's best-known structures."}
]

def clean(value: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]*>", " ", value or ""))).strip()

def accepted_license(name: str) -> bool:
    value=(name or "").lower()
    return ("public domain" in value or value.startswith("cc0") or
            value.startswith("cc by") or value.startswith("cc-by") or
            "creative commons attribution" in value)

def commons_candidates(session: requests.Session, query: str):
    params={
        "action":"query", "format":"json", "generator":"search",
        "gsrsearch":query, "gsrnamespace":6, "gsrlimit":50,
        "gsrsort":"relevance", "prop":"imageinfo",
        "iiprop":"url|size|mime|extmetadata", "iiurlwidth":2200
    }
    response=session.get("https://commons.wikimedia.org/w/api.php",params=params,timeout=45)
    response.raise_for_status()
    pages=response.json().get("query",{}).get("pages",{})
    return sorted(pages.values(),key=lambda p:p.get("index",999999))

FALLBACK_QUERIES = [
    "Eiffel Tower under construction historical photograph",
    "Tour Eiffel construction 1887 1888 photograph",
    "Eiffel Tower Exposition Universelle 1889 historical photograph",
    "Louis Emile Durandelle Eiffel Tower construction",
    "Champ de Mars Eiffel Tower 1889 archival photograph"
]

def fetch_one_for_scene(session, scene, used_titles, used_hashes, output_path):
    errors=[]
    queries=list(scene["query"])+FALLBACK_QUERIES
    for query in queries:
        try:
            candidates=commons_candidates(session,query)
        except Exception as exc:
            errors.append(str(exc))
            continue
        for page in candidates:
            title=page.get("title","")
            if not title or title in used_titles:
                continue
            if re.search(r"\.(svg|pdf|djvu|gif)$",title,re.I):
                continue
            if re.search(r"\b(?:19[5-9]\d|20\d\d)\b",title):
                continue
            info_list=page.get("imageinfo") or []
            if not info_list:
                continue
            info=info_list[0]
            metadata=info.get("extmetadata") or {}
            license_name=clean((metadata.get("LicenseShortName") or {}).get("value",""))
            if not accepted_license(license_name):
                continue
            mime=info.get("mime","")
            if mime not in ("image/jpeg","image/png","image/webp","image/tiff"):
                continue
            if int(info.get("width",0))<700 or int(info.get("height",0))<450:
                continue
            url=info.get("thumburl") or info.get("url")
            if not url:
                continue
            try:
                raw=session.get(url,timeout=60)
                raw.raise_for_status()
                data=raw.content
                digest=hashlib.sha256(data).hexdigest()
                if digest in used_hashes:
                    continue
                from io import BytesIO
                with Image.open(BytesIO(data)) as im:
                    im.verify()
                with Image.open(BytesIO(data)) as im:
                    dimensions=list(im.size)
                    im.convert("RGB").save(output_path,format="JPEG",quality=94,subsampling=0)
                author=clean((metadata.get("Artist") or {}).get("value","Unknown"))
                description=clean((metadata.get("ImageDescription") or {}).get("value",""))
                page_url="https://commons.wikimedia.org/wiki/"+requests.utils.quote(title.replace(" ","_"),safe=":_()!,.-")
                record={
                    "title":title,"author":author,"license":license_name,
                    "license_url":clean((metadata.get("LicenseUrl") or {}).get("value","")),
                    "commons_url":page_url,"source_url":url,"sha256":digest,
                    "source_dimensions":dimensions,"mime":mime,
                    "description":description,"search_query":query,
                    "file":output_path.name
                }
                used_titles.add(title); used_hashes.add(digest)
                return record
            except Exception as exc:
                errors.append(str(exc)[:180])
                continue
        time.sleep(0.2)
    raise RuntimeError("No unique, high-resolution, public-domain/CC image found for '%s'. Searches: %s. Errors: %s" %
                       (scene["title"],queries,errors[-3:]))

def motion_for(index):
    # Each image gets a different slow camera move; no visual elements are added.
    patterns=[
      ("1+0.075*on/215","(iw-iw/zoom)*(on/215)","(ih-ih/zoom)*0.35"),
      ("1.075-0.075*on/215","(iw-iw/zoom)*(1-on/215)","(ih-ih/zoom)*0.55"),
      ("1+0.065*on/215","(iw-iw/zoom)*0.50","(ih-ih/zoom)*(1-on/215)"),
      ("1+0.080*on/215","(iw-iw/zoom)*0.30","(ih-ih/zoom)*(on/215)"),
      ("1.08-0.07*on/215","(iw-iw/zoom)*(on/215)","(ih-ih/zoom)*0.50")
    ]
    return patterns[index % len(patterns)]

def build_video(images, output):
    inputs=["ffmpeg","-hide_banner","-loglevel","error","-y"]
    for image_path in images:
        inputs += ["-loop","1","-framerate",str(FPS),"-t",str(SCENE_SECONDS),"-i",str(image_path)]
    filters=[]
    for i in range(len(images)):
        zoom,x,y=motion_for(i)
        filters.append(
            "[%d:v]scale=1920:1080:force_original_aspect_ratio=increase,"
            "crop=1920:1080,zoompan=z='%s':x='%s':y='%s':d=%d:s=%dx%d:fps=%d,"
            "setsar=1,settb=AVTB,setpts=PTS-STARTPTS,format=yuv420p[v%d]" %
            (i,zoom,x,y,FRAMES_PER_SCENE,W,H,FPS,i)
        )
    # Hard chapter cuts: each 9-second section is a different imported source image.
    labels="".join("[v%d]"%i for i in range(len(images)))
    filters.append("%sconcat=n=%d:v=1:a=0[vout]"%(labels,len(images)))
    cmd=inputs+["-filter_complex",";".join(filters),"-map","[vout]","-an",
        "-c:v","libx264","-preset","medium","-crf","18","-pix_fmt","yuv420p",
        "-r",str(FPS),"-movflags","+faststart",str(output)]
    subprocess.run(cmd,check=True)

def narration_text():
    return "\n\n".join(scene["narration"] for scene in SCENES)+"\n"

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--output-dir",default="dist/eiffel-tower")
    args=parser.parse_args()
    out=Path(args.output_dir)
    media=out/"media"
    media.mkdir(parents=True,exist_ok=True)
    session=requests.Session()
    session.headers.update({"User-Agent":USER_AGENT})
    used_titles=set(); used_hashes=set()
    records=[]; image_paths=[]
    print("Downloading 20 distinct, licence-checked historical images from Wikimedia Commons.",flush=True)
    for i,scene in enumerate(SCENES):
        path=media/("scene-%02d.jpg"%(i+1))
        record=fetch_one_for_scene(session,scene,used_titles,used_hashes,path)
        records.append({"scene_number":i+1,"scene_title":scene["title"],**record})
        image_paths.append(path)
        print("Scene %02d/20: %s | %s | %s"%(i+1,scene["title"],record["title"],record["license"]),flush=True)
        time.sleep(0.25)
    if len(set(r["sha256"] for r in records))!=len(SCENES):
        raise RuntimeError("Duplicate image check failed.")
    (out/"assets_manifest.json").write_text(json.dumps(records,indent=2,ensure_ascii=False),encoding="utf-8")
    (out/"narration.txt").write_text(narration_text(),encoding="utf-8")
    (out/"sources-and-credits.txt").write_text(
        "IMAGE SOURCES AND LICENCES\n"
        "Every visible scene is a downloaded Wikimedia Commons image file. No AI-generated images, "
        "drawn artwork, coded graphics, text overlays, synthetic backgrounds, diagrams, or map renderings are used.\n"
        "Each scene contains one unique imported image. Camera movement is a crop/zoom of that image only.\n\n"+
        "\n".join("#%02d %s\nFile: %s\nAuthor: %s\nLicence: %s\nLicence URL: %s\nCommons: %s\nSearch: %s\nDescription: %s\n" %
                  (r["scene_number"],r["scene_title"],r["title"],r["author"],r["license"],r["license_url"],r["commons_url"],r["search_query"],r["description"])
                  for r in records),encoding="utf-8")
    storyboard={"title":"The Eiffel Tower — How an Idea Became an Icon",
        "duration_seconds":180,"fps":FPS,"resolution":[W,H],
        "scene_count":len(SCENES),"unique_imported_images":len(records),
        "generated_images":0,"coded_visual_elements":0,"text_overlays":0,
        "all_scenes_use_distinct_imported_images":True,
        "scenes":[{"start":i*SCENE_SECONDS,"duration":SCENE_SECONDS,"title":s["title"],
                   "image":records[i]["file"],"image_source":records[i]["commons_url"],
                   "camera_move":("push/pan A" if i%5==0 else "pull/pan B" if i%5==1 else "vertical pan" if i%5==2 else "diagonal pan" if i%5==3 else "reverse pan"),
                   "narration":s["narration"]} for i,s in enumerate(SCENES)]}
    (out/"storyboard.json").write_text(json.dumps(storyboard,indent=2,ensure_ascii=False),encoding="utf-8")
    video=out/"eiffel-tower-documentary.mp4"
    print("Rendering 20 unique scenes with camera movement only.",flush=True)
    build_video(image_paths,video)
    probe=subprocess.run(["ffprobe","-v","error","-show_entries","format=duration,size",
        "-show_entries","stream=codec_name,width,height,r_frame_rate,nb_frames","-of","json",str(video)],
        capture_output=True,text=True,check=True)
    info=json.loads(probe.stdout)
    duration=float(info["format"]["duration"])
    stream=info["streams"][0]
    if abs(duration-180)>0.2 or stream.get("width")!=W or stream.get("height")!=H:
        raise RuntimeError("Render validation failed: duration/resolution mismatch: "+json.dumps(info))
    if stream.get("r_frame_rate")!="24/1":
        raise RuntimeError("Frame-rate validation failed: "+str(stream.get("r_frame_rate")))
    report={"duration_seconds":duration,"resolution":[W,H],"fps":FPS,
        "unique_imported_image_files":len(records),"distinct_images_used":len(used_hashes),
        "generated_images":0,"coded_visual_elements":0,"text_overlays":0,
        "video_clips":0,"audio_tracks":0,"all_images_licence_checked":True,
        "all_scenes_use_distinct_imported_images":True,"ffprobe":info}
    (out/"render_report.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    project={
      "id":"eiffel-tower-documentary-imported-images",
      "name":"The Eiffel Tower — Imported Historical Images Only",
      "schemaVersion":2,
      "settings":{"width":W,"height":H,"fps":FPS,"sampleRate":48000,"duration":180,"background":"#000000"},
      "tracks":[{"id":"V1","name":"Imported historical images","kind":"video","hidden":False,"locked":False,"muted":False}],
      "clips":[],"markers":[],"assets":[],"createdAt":datetime.now(timezone.utc).isoformat()
    }
    for i,record in enumerate(records):
        aid="eiffel-image-%02d"%(i+1)
        package_path="media/"+record["file"]
        project["assets"].append({"id":aid,"name":record["file"],"type":"image","duration":SCENE_SECONDS,
                                  "mimeType":"image/jpeg","packagePath":package_path})
        project["clips"].append({
          "id":"scene-clip-%02d"%(i+1),"assetId":aid,"name":SCENES[i]["title"],
          "trackId":"V1","kind":"image","start":i*SCENE_SECONDS,"duration":SCENE_SECONDS,
          "sourceIn":0,"speed":1,"opacity":100,"scale":100,"rotation":0,"x":0,"y":0,
          "gain":0,"pan":0,"mute":False,"keyframes":[
              {"time":0,"x":0,"y":0,"scale":100,"opacity":100,"rotation":0,"interpolation":"ease-in-out"},
              {"time":SCENE_SECONDS,"x":0,"y":0,"scale":108 if i%2==0 else 100,"opacity":100,"rotation":0,"interpolation":"ease-in-out"}
          ],"effects":[],"blendMode":"source-over","fit":"cover"
        })
        project["markers"].append({"id":"chapter-%02d"%(i+1),"time":i*SCENE_SECONDS,"name":SCENES[i]["title"]})
    (out/"project.json").write_text(json.dumps(project,indent=2,ensure_ascii=False),encoding="utf-8")
    with zipfile.ZipFile(out/"eiffel-tower-editable-project.zip","w",compression=zipfile.ZIP_STORED) as zf:
        zf.write(out/"project.json","project.json")
        for image_path in image_paths:
            zf.write(image_path,"media/"+image_path.name)
        for name in ("assets_manifest.json","narration.txt","storyboard.json","sources-and-credits.txt","render_report.json"):
            zf.write(out/name,name)
    print("COMPLETE: 20 unique imported photos; 20 distinct scenes; no generated or coded visuals; 180 seconds; 1280x720; 24 fps.",flush=True)

if __name__=="__main__":
    main()
