import { AKeyFrame } from "../../core/definition/definitions.ts";
import { audios, AudioSheet } from "../../core/lang/audiosheet.ts";
import { FrameData, kspr, KSPR } from "../../core/lang/kspr.ts"
import { Rect } from "../../core/math/geometry.ts";
import { v2, Vec2 } from "../../core/math/vec2.ts"
import { StaticStream } from "../../core/net/stream.ts";
import { type Renderer, type Texture } from "../rendering/renderer.ts"
import { type AudioEngine,type Reverb,type ReverbDef } from "./sounds.ts";
export interface SourceBase{
    id:string
    src:string
}
export interface SoundDef {
    src:string
    volume?:number
    slice?:SoundSlice
}
export interface ReverbLoadDef extends Omit<ReverbDef,"sound">{
    sound?:Sound|string
}
export interface SoundSlice{
    start:number
    duration:number
}
export interface Sound extends SourceBase{
    volume:number
    buffer:AudioBuffer
    slice?:SoundSlice
}
export interface Animation extends SourceBase{
    keyframes:AKeyFrame[]
}
/*export abstract class Frame implements SourceBase{
    id:string=""
    src:string=""
    url:string=""
    blob?:Blob
    blob_created?:boolean

    resource_type=0
    frame_type=0
    
    frame_size!:Vec2
    frame_rect?:Rect

    abstract free():void
}
export class TextureFrame extends Frame{
    image?:HTMLImageElement
    texture?:Texture

    texcoords:Float32Array

    constructor(texture:Texture,texcoords:number[]){
        super()
        this.texture=texture
        this.frame_size=this.texture.size
        this.texcoords=new Float32Array(texcoords)
    }
    free(){
        if(this.texture){
            this.texture.free()
            this.texture=undefined
        }
        if(this.blob&&this.blob_created)URL.revokeObjectURL(this.url)
    }
}
export class VectorFrame extends Frame{
    command:RenderCMD[]=[]

    constructor(){
        super()
    }
    override free(): void {
        this.command.length=0
    }
}*/
export class Frame implements SourceBase{
    id:string=""
    src:string=""
    url:string=""
    blob?:Blob
    blob_created?:boolean
    group:string=""

    image?:HTMLImageElement
    texture?:Texture

    frame_rect?:Rect
    frame_size:Vec2

    texcoords:Float32Array

    constructor(texture:Texture,texcoords:number[]){
        this.texture=texture
        this.frame_size=this.texture.size
        this.texcoords=new Float32Array(texcoords)
    }
    free(){
        if(this.texture){
            this.texture.free()
            this.texture=undefined
        }
        if(this.blob&&this.blob_created)URL.revokeObjectURL(this.url)
    }
}
export const TextureFrame=Frame
export interface FontLetter{
    frame?:Frame
    advance:number
    offset:Vec2
    size:Vec2
}
export interface FontAtlasOptions{
    size?:number
    weight?:string|number
    chars?:string
    padding?:number
    src?:string
}
export const font_atlas_default_chars=(()=>{
    let s=""
    for(let i=32;i<127;i++)s+=String.fromCharCode(i)
    for(let i=160;i<256;i++)s+=String.fromCharCode(i)
    return s
})()
export class FontAtlas implements SourceBase{
    id:string
    src:string
    font:string
    texture?:Texture
    letters:Record<number,FontLetter>={}
    line_height:number=1.2
    ascent:number=0.8
    fallback?:FontLetter

    constructor(id:string,font:string){
        this.id=id
        this.src=id
        this.font=font
    }
    letter(code:number):FontLetter|undefined{
        return this.letters[code]??this.fallback
    }
    width(text:string,size:number):number{
        let w=0
        for(const ch of text){
            const l=this.letter(ch.codePointAt(0)!)
            if(l)w+=l.advance
        }
        return w*size
    }
    free(){
        this.texture?.free()
        this.texture=undefined
        this.letters={}
        this.fallback=undefined
    }
}
export type Source=Frame|Sound|Animation
export class ResourcesManager {
    // Sources
    imported:Record<string,{frames:string[],sounds:string[]}>={}
    frames:Record<string,Frame>={}
    sounds:Record<string,Sound>={}
    animations:Record<string,Animation>={}
    reverbs:Record<string,Reverb>={}
    fonts:Record<string,FontAtlas>={}

    blobs:Record<string,{blob:Blob,url:string,group:string}>={}

    canvas:HTMLCanvasElement
    ctx:CanvasRenderingContext2D

    renderer:Renderer

    default_frame!:Frame
    default_frame_enabled:boolean=false

    constructor(renderer:Renderer,public audio:AudioEngine){
        this.renderer=renderer

        this.canvas=document.createElement("canvas")
        this.ctx=this.canvas.getContext("2d")!

        this.init_default_frame()
    }
    private init_default_frame(){
        const canvas=document.createElement("canvas")

        canvas.width=64
        canvas.height=64

        const ctx=canvas.getContext("2d")!

        ctx.fillStyle="magenta"
        ctx.fillRect(0,0,64,64)

        ctx.fillStyle="black"
        ctx.fillRect(0,0,32,32)

        ctx.fillRect(32,32,32,32)

        const image=new Image()

        image.onload=()=>{
            const frame=new TextureFrame(this.renderer.load_texture(image),[
                0,1,
                1,1,
                0,0,

                0,0,
                1,1,
                1,0
            ])
            frame.id="default"
            frame.src="default"
            this.default_frame=frame
        }

        image.src=canvas.toDataURL()
    }

    async load_source(id:string,src:string,volume:number=1,callback?:(msg:string)=>void,overwrite:boolean=false):Promise<Source|undefined>{
        if(src.endsWith(".svg")||src.endsWith(".png")){
            //return await this.load_frame(id,src,group,callback)
        }else if(src.endsWith(".mp3")||src.endsWith(".wav")){
            return await this.load_sound(id,{src:src,volume:volume},callback,overwrite)
        }else if(src.endsWith(".kanim")){
            return await this.load_animation(id,src,callback)
        }else if(src.endsWith(".kspr")){
            const v=new StaticStream(await(await(fetch(src))).arrayBuffer())
            await this.parse_kspr(kspr.load(v),id,undefined,callback)
        }else if(src.endsWith(".ksnd")){
            const v=new StaticStream(await(await(fetch(src))).arrayBuffer())
            await this.parse_ksnd(audios.read(v),id,callback)
        }
        return undefined
    }
    load_image(src:string){
        return new Promise<HTMLImageElement>((resolve,reject)=>{
            const img=new Image()
            img.onload=()=>resolve(img)
            img.onerror=reject
            img.src=src
        })
    }

    create_frame(texture:Texture,rect:Rect,src:string=""){
        const frame=new TextureFrame(texture,[
            rect.min.x,rect.max.y,
            rect.max.x,rect.max.y,
            rect.min.x,rect.min.y,

            rect.min.x,rect.min.y,
            rect.max.x,rect.max.y,
            rect.max.x,rect.min.y
        ])

        frame.src=src
        frame.url=src

        return frame
    }

    load_frames(frames:Record<string,FrameData>,scale:number,imported:string="",image:HTMLImageElement,callback?:(item:string)=>void){
        const texture=this.renderer.load_texture(image)
        const iw=image.width
        const ih=image.height
        for(const [id,data] of Object.entries(frames)){
            if(callback)callback(data.src)
            const rect={
                min:v2(data.x/iw,1-((data.y+data.h)/ih)),
                max:v2((data.x+data.w)/iw,1-(data.y/ih)),
            }
            const frame=this.create_frame(texture,rect,data.src??id)
            frame.id=id
            frame.url=frame.src
            frame.frame_rect={
                min:v2(data.x,data.y),
                max:v2(data.x+data.w,data.y+data.h)
            }
            frame.frame_size=v2(
                data.w/scale,
                data.h/scale
            )
            if(this.blobs[frame.id]){
                frame.blob=this.blobs[frame.id].blob
                frame.url=this.blobs[frame.id].url
            }
            this.frames[frame.id]=frame
            if(this.imported[imported])this.imported[imported].frames.push(frame.id)
        }
    }
    async parse_kspr(kspr:KSPR,imported:string="",resolution?:string,callback?:(item:string)=>void){
        if(imported&&!this.imported[imported])this.imported[imported]={frames:[],sounds:[]}
        /*for(const asset of kspr.assets) {
            if(asset.type !== "text")continue
            if(!asset.path.endsWith(".svg"))continue
            const blob = new Blob([asset.content],{type:"image/svg+xml"})
            this.blobs[asset.id]={
                blob,
                url:URL.createObjectURL(blob),
                group
            }
        }*/
        for(const r in kspr.sheets){
            if(resolution&&r!==r)continue
            const res=kspr.sheets[r]
            for(const atlas of res.atlases){
                if(!atlas.image)continue
                const blob=new Blob([atlas.image.data as BlobPart])
                const url=URL.createObjectURL(blob)
                const image=await this.load_image(url)
                URL.revokeObjectURL(url)
                this.load_frames(atlas.frames,res.scale,imported,image,callback)
            }
        }
        for(const v in kspr.audios){
            await this.parse_ksnd(kspr.audios[v],imported)
        }
    }
    async parse_ksnd(val:AudioSheet,imported:string="",callback?:(item:string)=>void){
        if(imported&&!this.imported[imported])this.imported[imported]={frames:[],sounds:[]}
        const sound:Sound={
            buffer:await this.audio.ctx.decodeAudioData((val.audio??new Uint8Array()).buffer as ArrayBuffer),
            id:"audio_buffer_"+val,
            src:"audio_buffer_"+val,
            volume:1
        }
        for(const sd of val.sounds){
            callback?.(sd.name)
            this.sounds[sd.name] = {
                id:sd.name,
                src:sound.src,
                volume:sound.volume,
                buffer:sound.buffer,
                slice:{
                    start:sd.startSample/val.sampleRate,
                    duration:sd.sampleCount/val.sampleRate,
                }
            }
            if(this.imported[imported])this.imported[imported].sounds.push(sd.name)
        }
    }
    async load_sound(id:string,def:SoundDef,callback?:(msg:string)=>void,overwrite:boolean=false){
        if(callback)callback(def.src)
        if(this.sounds[id]){
            if(overwrite)this.unload_sound(id)
            else return this.sounds[id]
        }

        const response=await fetch(def.src)
        const arrayBuffer=await response.arrayBuffer()
        const buffer=await this.audio.ctx.decodeAudioData(
            arrayBuffer
        )
        const sound:Sound={
            id,
            src:def.src,
            volume:def.volume??1,
            buffer,
            slice:def.slice
        }

        this.sounds[id]=sound

        return sound
    }
    async load_animation(id:string,keyframes:AKeyFrame[]|string,callback?:(item:string)=>void):Promise<Animation>{
        let path=""
        if(typeof keyframes==="string"){
            path=keyframes
            keyframes=(await this.load_json(keyframes,callback)) as AKeyFrame[]
        }
        this.animations[id]={
            id:id,
            src:path,
            keyframes:keyframes,
        }
        return this.animations[id]
    }
    load_reverb(id:string,def:ReverbLoadDef={},overwrite:boolean=false):Reverb{
        if(this.reverbs[id]){
            if(!overwrite)return this.reverbs[id]
            this.unload_reverb(id)
        }
        const sound=typeof def.sound==="string"?this.get_sound(def.sound):def.sound
        if(def.sound!==undefined&&!sound)console.warn(`Reverb "${id}": sound "${def.sound}" not found`)
        const reverb=this.audio.create_reverb(id,{...def,sound})
        this.reverbs[id]=reverb
        return reverb
    }
    async render_text(text: string, size = 32, color = "white", font = "Arial",max_width?: number,line_height:number=1){
        const canvas = this.canvas
        const ctx = this.ctx

        ctx.font = `${size}px ${font}`
        const lines: string[] = []

        const pushWord = (word: string) => {
            if (!max_width || ctx.measureText(word).width <= max_width) {
                return [word]
            }
            const result: string[] = []
            let current = ""

            for (const ch of word) {
                const test = current + ch

                if (ctx.measureText(test).width <= max_width || current.length === 0) {
                    current = test
                } else {
                    result.push(current)
                    current = ch
                }
            }

            if (current.length > 0) {
                result.push(current)
            }

            return result
        }

        if (max_width === undefined) {
            lines.push(...text.split("\n"))
        } else {
            for (const paragraph of text.split("\n")) {
                let line = ""
                for (const originalWord of paragraph.split(" ")) {
                    const words = pushWord(originalWord)
                    for (const word of words) {
                        if (line.length === 0) {
                            line = word
                            continue
                        }
                        const test = line + " " + word
                        if (ctx.measureText(test).width <= max_width) {
                            line = test
                        } else {
                            lines.push(line)
                            line = word
                        }
                    }
                }
                lines.push(line)
            }
        }
        let width = 0
        for (const line of lines) {
            width = Math.max(width, ctx.measureText(line).width)
        }
        canvas.width = Math.max(1,Math.ceil(max_width ?? width))

        const lineHeight = size * line_height
        canvas.height = Math.max(1,Math.ceil(lines.length * lineHeight))

        ctx.font = `${size}px ${font}`
        ctx.fillStyle = color
        ctx.textBaseline = "top"

        ctx.clearRect(0, 0, canvas.width, canvas.height)
        for (let i = 0; i < lines.length; i++) {
            ctx.fillText(lines[i], 0, i * lineHeight)
        }

        return await this.load_frame_from_canvas(canvas)
    }
    async font_atlas(id:string,font:string,options:FontAtlasOptions={}):Promise<FontAtlas>{
        const px=options.size??48
        const weight=options.weight??"normal"
        const pad=options.padding??2
        const chars=options.chars??font_atlas_default_chars
        if(this.fonts[id])return this.fonts[id]

        if(options.src){
            const face=new FontFace(font,`url(${options.src})`,{weight:String(weight)})
            await face.load()
            document.fonts.add(face)
        }
        const generic=["serif","sans-serif","monospace","cursive","fantasy","system-ui"]
        const family=/[,"']/.test(font)||generic.includes(font)?font:`"${font}"`
        const css=`${weight} ${px}px ${family}`
        try{
            await document.fonts.load(css,chars)
        }catch{
            console.warn(`Font "${font}" could not be loaded`)
        }

        const canvas=document.createElement("canvas")
        const ctx=canvas.getContext("2d")!
        ctx.font=css
        const ref=ctx.measureText("Mg")
        const ascent=ref.fontBoundingBoxAscent??px*0.8
        const descent=ref.fontBoundingBoxDescent??px*0.2

        const atlas=new FontAtlas(id,font)
        atlas.ascent=ascent/px
        atlas.line_height=(ascent+descent)/px

        const width=1024
        const places:{code:number,ch:string,x:number,y:number,w:number,h:number,left:number,top:number}[]=[]
        let x=0,y=0,row=0
        for(const ch of chars){
            const code=ch.codePointAt(0)!
            if(atlas.letters[code])continue
            const m=ctx.measureText(ch)
            const left=Math.ceil(m.actualBoundingBoxLeft)
            const top=Math.ceil(m.actualBoundingBoxAscent)
            const w=left+Math.ceil(m.actualBoundingBoxRight)
            const h=top+Math.ceil(m.actualBoundingBoxDescent)
            atlas.letters[code]={advance:m.width/px,offset:v2((-left-pad)/px,(ascent-top-pad)/px),size:v2((w+pad*2)/px,(h+pad*2)/px)}
            if(w<=0||h<=0)continue
            const pw=w+pad*2,ph=h+pad*2
            if(x+pw>width){
                x=0
                y+=row
                row=0
            }
            places.push({code,ch,x,y,w:pw,h:ph,left,top})
            x+=pw
            row=Math.max(row,ph)
        }
        const height=Math.max(1,y+row)
        canvas.width=width
        canvas.height=height
        ctx.font=css
        ctx.fillStyle="white"
        ctx.textBaseline="alphabetic"
        ctx.clearRect(0,0,width,height)
        for(const p of places)ctx.fillText(p.ch,p.x+pad+p.left,p.y+pad+p.top)

        const base=await this.load_frame_from_canvas(canvas)
        atlas.texture=base.texture
        for(const p of places){
            const frame=this.create_frame(atlas.texture!,{
                min:v2(p.x/width,1-((p.y+p.h)/height)),
                max:v2((p.x+p.w)/width,1-(p.y/height)),
            },`${id}:${p.code}`)
            frame.id=frame.src
            frame.frame_size=v2(p.w,p.h)
            atlas.letters[p.code].frame=frame
        }
        atlas.fallback=atlas.letters["?".codePointAt(0)!]
        this.fonts[id]=atlas
        return atlas
    }
    unload_font_atlas(id:string){
        const atlas=this.fonts[id]
        if(!atlas)return
        atlas.free()
        delete this.fonts[id]
    }
    load_frame_from_canvas(canvas:HTMLCanvasElement){
        const image=new Image()
        const src=canvas.toDataURL()
        return new Promise<Frame>((resolve)=>{
            image.onload=()=>{
                const texture=this.renderer.load_texture(image)
                const frame=this.create_frame(texture,{min:v2.zero(),max:v2.one()})
                resolve(frame)
            }
            image.src=src
        })
    }

    get_frame(id:string):Frame{
        if(!this.frames[id]){
            if(this.default_frame_enabled){
                return this.default_frame
            }
        }
        return this.frames[id]
    }
    get_sound(id:string):Sound{
        const sound=this.sounds[id]
        return sound
    }
    get_animation(id:string):Animation{
        const animation=this.animations[id]
        return animation
    }
    get_reverb(id:string):Reverb{
        return this.reverbs[id]
    }

    unload_frame(id:string){
        const frame=this.frames[id]
        if(!frame)return
        frame.free()
        delete this.frames[id]
    }
    unload_sound(id:string){
        if(!this.sounds[id])return
        delete this.sounds[id]
    }
    unload_animation(id:string){
        const animation=this.animations[id]
        if(!animation)return
        delete this.animations[id]
    }
    unload_reverb(id:string){
        const reverb=this.reverbs[id]
        if(!reverb)return
        reverb.destroy()
        delete this.reverbs[id]
    }
    unload_blob(blob:string){
        if(!this.blobs[blob])return
        URL.revokeObjectURL(this.blobs[blob].url)
        delete this.blobs[blob]
    }
    unload_imported(imported:string){
        for(const v of this.imported[imported].frames){
            this.unload_frame(v)
        }
        for(const v of this.imported[imported].sounds){
            this.unload_sound(v)
        }
        delete this.imported[imported]
    }
    clear(){
        for(const r of Object.keys(this.frames)){
            this.unload_frame(r)
        }
        for(const r of Object.keys(this.sounds)){
            this.unload_sound(r)
        }
        for(const r of Object.keys(this.animations)){
            this.unload_sound(r)
        }
        for(const r of Object.keys(this.blobs)){
            this.unload_blob(r)
        }
        for(const r of Object.keys(this.reverbs)){
            this.unload_reverb(r)
        }
        for(const r of Object.keys(this.fonts)){
            this.unload_font_atlas(r)
        }
    }

    async load_json(path:string,callback?:(msg:string)=>void):Promise<any>{
        callback?.(path)
        return await(await fetch(path)).json()
    }
}