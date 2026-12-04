import { v2, Vec2 } from "../../core/math/vec2.ts";
import { GL2D_CosmicBatchArgs, GL2D_CosmicBatchAttr, GL2D_SimpleBatchArgs, GL2D_SimpleBatchAttr, GL2D_TexBatchArgs, GL2D_TexBatchAttr, GL3D_SimpleMatArgs, GL3D_SimpleMatAttr, GLF_CosmicBatch, GLF_Simple3, GLF_SimpleBatch, GLF_TextureBatch } from "./materials.ts";
import { Color, ColorM } from "../../core/math/color.ts";
import { Matrix } from "../../core/math/matrix.ts";
import { Context2D, GLContext2D } from "./context.ts";
export interface Material{
    renderer:Renderer
    initialized?:boolean
    initialize?:(material:Material)=>void
    draw(material:Material,matrix:Matrix,attr:any):void
    free():void
}
export interface Texture{
    size:Vec2
    material?:Material
    id:number
    slot:number

    to_blob(canvas:HTMLCanvasElement,ctx:CanvasRenderingContext2D,type?:string):Promise<Blob|undefined>
    free():void
}

export class GLTexture implements Texture{
    size:Vec2

    renderer:WebglRenderer
    texture?:WebGLTexture
    framebuffer?:WebGLFramebuffer
    material?:Material

    id:number
    slot:number=-1
    group?:GLTextureGroup

    constructor(size: Vec2,texture:WebGLTexture,renderer:WebglRenderer){
        this.renderer=renderer
        this.size=size
        this.texture=texture
        this.id=renderer.next_texture_id++
        renderer.register_texture(this)
    }

    to_blob(canvas:HTMLCanvasElement,ctx: CanvasRenderingContext2D, type: string="image/png"): Promise<Blob|undefined>{
        if(!this.framebuffer)return new Promise(resolve=>resolve(undefined))

        const pixels = new Uint8Array(this.size.x*this.size.y*4)
        this.renderer.gl.bindFramebuffer(this.renderer.gl.FRAMEBUFFER,this.framebuffer)
        this.renderer.gl.readPixels(0,0,this.size.x,this.size.y,this.renderer.gl.RGBA,this.renderer.gl.UNSIGNED_BYTE,pixels)
        
        canvas.width = this.size.x
        canvas.height = this.size.y

        ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels),this.size.x,this.size.y),0,0)

        return new Promise(resolve=>{
            canvas.toBlob(blob=>resolve(blob!),type)
        })
    }

    free(): void {
        if(this.texture){
            const r=this.renderer
            if(r.current_texture===this)r.unbind_texture()
            if(this.framebuffer)r.gl.deleteFramebuffer(this.framebuffer)
            r.unregister_texture(this)
            r.forget_texture(this.texture)
            r.gl.deleteTexture(this.texture)
            this.texture=undefined
            this.framebuffer=undefined
            this.material=undefined
        }
    }
}
export class GLTextureGroup{
    readonly id:number
    readonly textures:(GLTexture|undefined)[]
    readonly material:GLMaterial<GL2D_TexBatchArgs,GL2D_TexBatchAttr>
    private free_slots:number[]=[]
    count:number=0

    constructor(id:number,renderer:WebglRenderer){
        this.id=id
        const units=renderer.texture_units
        this.textures=new Array(units).fill(undefined)
        for(let i=units-1;i>=0;i--)this.free_slots.push(i)
        this.material=renderer.factorys2D.texture_batch.create({texture_group:this})
    }
    get full():boolean{
        return this.free_slots.length===0
    }
    add(texture:GLTexture):boolean{
        const slot=this.free_slots.pop()
        if(slot===undefined)return false
        this.textures[slot]=texture
        texture.slot=slot
        texture.group=this
        texture.material=this.material
        this.count++
        return true
    }
    remove(texture:GLTexture){
        if(texture.group!==this||this.textures[texture.slot]!==texture)return
        this.textures[texture.slot]=undefined
        this.free_slots.push(texture.slot)
        this.free_slots.sort((a,b)=>b-a)
        texture.group=undefined
        texture.slot=-1
        this.count--
    }
}
export abstract class Renderer {
    canvas: HTMLCanvasElement
    draw_calls:number=0
    constructor(canvas: HTMLCanvasElement) {
        this.canvas = canvas
    }

    /** Id da proxima textura criada */
    next_texture_id:number=1

    abstract empty_texture(): Texture
    abstract create_texture(width:number,height:number,smooth?:boolean):Texture
    abstract load_texture(img:HTMLImageElement,smooth?:boolean):Texture

    abstract bind_texture(texture:Texture):void
    abstract unbind_texture():void

    abstract create_context():Context2D
    abstract create_buffer():RenderBuffer

    abstract set_background_color(color:Color):void
    abstract clear(): void
    bind(){
    }

    full_canvas(max_ration?:number,roundPixels?:boolean){
        fullCanvas(this.canvas,max_ration,roundPixels)
    }
}
export abstract class RenderBuffer{
    abstract bind():void
    abstract upload_f32(data:Float32Array,usage?:number):void
    abstract upload_u8(data:Uint8Array,usage?:number):void
    abstract free():void
}
export class GLDynamicBuffer extends RenderBuffer{
    buffer: WebGLBuffer
    size = 0
    draw_calls:number=0
    private disposed = false
    constructor(private gl: WebGLRenderingContext) {
        super()
        this.buffer = gl.createBuffer()!
    }
    bind(){
        if(this.disposed)return
        this.gl.bindBuffer(this.gl.ARRAY_BUFFER,this.buffer)
    }
    upload_f32(data: Float32Array, usage: number = 35048) {
        if (this.disposed) return

        const gl = this.gl
        gl.bindBuffer(this.gl.ARRAY_BUFFER, this.buffer)

        if (data.length > this.size) {
            this.size = data.length
            gl.bufferData(this.gl.ARRAY_BUFFER, data, usage)
        } else {
            gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, data)
        }
    }
    upload_u8(data: Uint8Array, usage: number = 35048) {
        if (this.disposed) return
        const gl = this.gl
        gl.bindBuffer(this.gl.ARRAY_BUFFER, this.buffer)
        if (data.length > this.size) {
            this.size = data.length
            gl.bufferData(this.gl.ARRAY_BUFFER, data, usage)
        } else {
            gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, data)
        }
    }
    exists(): boolean {
        return !!this.buffer && this.gl.isBuffer(this.buffer)
    }
    free() {
        if (this.disposed) return
        if (this.buffer && this.gl.isBuffer(this.buffer)) {
            this.gl.deleteBuffer(this.buffer)
        }

        this.buffer = null as any
        this.size = 0
        this.disposed = true
    }
}
// deno-lint-ignore no-explicit-any
export type GLMaterial<Args=any,Attr=any>={
    renderer:Renderer
    group:string
    factory:GLMaterialFactory<Args,Attr>
    draw:(mat:GLMaterial<Args,Attr>,matrix:Matrix,attr:Attr)=>void
    free:()=>void
}&Args
export interface GLMaterialFactory<Args,Attr>{
    create:(arg:Args)=>GLMaterial<Args,Attr>
    program:WebGLProgram
}
export type GLMaterialFactoryCall<Args,Attr>={vertex:string,frag:string,create:(gl:WebglRenderer,fac:GLMaterialFactory<Args,Attr>)=>(arg:Args)=>GLMaterial<Args,Attr>}

export class WebglRenderer extends Renderer {
    readonly gl: WebGLRenderingContext
    readonly factorys2D:{
        simple_batch:GLMaterialFactory<GL2D_SimpleBatchArgs,GL2D_SimpleBatchAttr>,
        texture_batch:GLMaterialFactory<GL2D_TexBatchArgs,GL2D_TexBatchAttr>,
        cosmic_batch:GLMaterialFactory<GL2D_CosmicBatchArgs,GL2D_CosmicBatchAttr>,
    }
    readonly factorys3D:{
        simple:GLMaterialFactory<GL3D_SimpleMatArgs,GL3D_SimpleMatAttr>,
    }
    readonly isWebGL2: boolean

    current_program?:WebGLProgram
    background:Color

    current_texture?:GLTexture

    readonly texture_units:number
    readonly texture_groups:GLTextureGroup[]=[]
    readonly null_texture:WebGLTexture

    private bound_units:(WebGLTexture|undefined)[]=[]
    private active_unit:number=-1

    proccess_factory<A,B>(fac_def:GLMaterialFactoryCall<A,B>):GLMaterialFactory<A,B>{
        const prog=this.createProgram(fac_def.vertex,fac_def.frag)
        const fac={
            program:prog
        }
        // deno-lint-ignore ban-ts-comment
        //@ts-ignore
        fac.create=fac_def.create(this,fac)
        // deno-lint-ignore ban-ts-comment
        //@ts-ignore
        return fac
    }

    quadVBO:WebGLBuffer
    quadTBO:WebGLBuffer

    constructor(canvas: HTMLCanvasElement, version: 1 | 2 = 2,antialias: boolean = true) {
        super(canvas);
        const gl =
            version === 2
                ? canvas.getContext("webgl2",{antialias})
                : canvas.getContext("webgl",{antialias})
        
        if (!gl) throw new Error(`Failed to initialize WebGL${version}`)
        // deno-lint-ignore no-explicit-any
        this.gl = gl as any
        this.isWebGL2 = version === 2
        this.background=ColorM.default.white

        this.texture_units=Math.max(1,Math.min(16,gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) as number))

        this.null_texture=gl.createTexture()!
        this.bind_unit(0,this.null_texture)
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,0]))

        this.factorys2D={
            simple_batch:this.proccess_factory(GLF_SimpleBatch),
            texture_batch:this.proccess_factory(GLF_TextureBatch(this.texture_units)),
            cosmic_batch:this.proccess_factory(GLF_CosmicBatch)
        }

        this.factorys3D={
            simple:this.proccess_factory(GLF_Simple3)
        }

        document.body.addEventListener("pointerdown", e => {
            canvas.dispatchEvent(new PointerEvent("pointerdown", {
                pointerId: e.pointerId,
                button: e.button,
                clientX: e.clientX,
                clientY: e.clientY,
                screenY: e.screenY,
                screenX: e.screenX
            }));
        });
        document.body.addEventListener("mousemove", e => {
            canvas.dispatchEvent(new PointerEvent("mousemove", {
                button: e.button,
                clientX: e.clientX,
                clientY: e.clientY,
                screenY: e.screenY,
                screenX: e.screenX
            }))
        })

        canvas.tabIndex = 0

        this.quadVBO = gl.createBuffer()
        this.quadTBO = gl.createBuffer()
        this.canvas.style.backgroundColor=`rgb(${0},${0},${0})`
    }
    create_context():GLContext2D{
        return new GLContext2D(this)
    }

    bind_unit(unit:number,texture:WebGLTexture){
        if(this.bound_units[unit]===texture)return
        const gl=this.gl
        if(this.active_unit!==unit){
            gl.activeTexture(gl.TEXTURE0+unit)
            this.active_unit=unit
        }
        gl.bindTexture(gl.TEXTURE_2D,texture)
        this.bound_units[unit]=texture
    }
    bind_texture_group(group:GLTextureGroup){
        const target=this.current_texture
        const units=this.texture_units
        const textures=group.textures
        for(let i=0;i<units;i++){
            const t=textures[i]
            this.bind_unit(i,(t===undefined||t===target||!t.texture)?this.null_texture:t.texture)
        }
    }
    forget_texture(texture:WebGLTexture){
        for(let i=0;i<this.bound_units.length;i++){
            if(this.bound_units[i]===texture)this.bound_units[i]=undefined
        }
    }
    reset_texture_cache(){
        this.bound_units.length=0
        this.active_unit=-1
    }

    register_texture(texture:GLTexture){
        for(const g of this.texture_groups){
            if(!g.full){
                g.add(texture)
                return
            }
        }
        const g=new GLTextureGroup(this.texture_groups.length,this)
        this.texture_groups.push(g)
        g.add(texture)
    }
    unregister_texture(texture:GLTexture){
        texture.group?.remove(texture)
    }

    override bind_texture(texture: GLTexture): void {
        if(this.current_texture)return
        const gl=this.gl

        if(texture.framebuffer){
            gl.bindFramebuffer(gl.FRAMEBUFFER,texture.framebuffer)
        }else{
            texture.framebuffer=gl.createFramebuffer()!
            gl.bindFramebuffer(gl.FRAMEBUFFER,texture.framebuffer)
            gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture.texture!,0)
        }

        this.current_texture=texture
        gl.viewport(0,0,texture.size.x,texture.size.y)
    }
    unbind_texture(){
        if(!this.current_texture?.framebuffer)return
        this.gl.bindFramebuffer(this.gl.FRAMEBUFFER,null)
        this.gl.viewport(0,0,this.canvas.width,this.canvas.height)
        this.current_texture=undefined
    }
    override empty_texture(): GLTexture {
        const te=this.gl.createTexture()!
        return new GLTexture(v2.zero(),te,this)
    }
    override create_texture(width:number,height:number,smooth:boolean=false):GLTexture{
        const gl=this.gl;
        const tex=gl.createTexture()!;
        this.bind_unit(0,tex);
        gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA,
            width,
            height,
            0,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            null
        );

        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,smooth?this.gl.LINEAR:this.gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,smooth?this.gl.LINEAR:this.gl.NEAREST);

        return new GLTexture(v2(width,height),tex,this)
    }
    override create_buffer():RenderBuffer{
        return new GLDynamicBuffer(this.gl)
    }
    override load_texture(img:HTMLImageElement,smooth:boolean=true):Texture{
        const texture=this.gl.createTexture()!
        this.bind_unit(0,texture)
        this.gl.texParameteri(
            this.gl.TEXTURE_2D,
            this.gl.TEXTURE_WRAP_S,
            this.gl.CLAMP_TO_EDGE
        )
        this.gl.texParameteri(
            this.gl.TEXTURE_2D,
            this.gl.TEXTURE_WRAP_T,
            this.gl.CLAMP_TO_EDGE
        )
        this.gl.texParameteri(
            this.gl.TEXTURE_2D,
            this.gl.TEXTURE_MIN_FILTER,
            smooth?this.gl.LINEAR:this.gl.NEAREST
        )
        this.gl.texParameteri(
            this.gl.TEXTURE_2D,
            this.gl.TEXTURE_MAG_FILTER,
            smooth?this.gl.LINEAR:this.gl.NEAREST
        )
        this.gl.texImage2D(
            this.gl.TEXTURE_2D,
            0,
            this.gl.RGBA,
            this.gl.RGBA,
            this.gl.UNSIGNED_BYTE,
            img
        )
        const tex=new GLTexture(v2(img.width,img.height),texture,this)
        return tex
    }


    createShader(src: string, type: number): WebGLShader {
        const shader = this.gl.createShader(type);
        if (shader) {
            this.gl.shaderSource(shader, src);
            this.gl.compileShader(shader);
            if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
                throw Error("" + this.gl.getShaderInfoLog(shader));
            }
            return shader;
        }
        throw Error("Can't create shader");
    }
    createProgram(vertex:string,frag:string):WebGLProgram{
        const p = this.gl.createProgram();
        this.gl.attachShader(p!, this.createShader(vertex, this.gl.VERTEX_SHADER))
        this.gl.attachShader(p!, this.createShader(frag, this.gl.FRAGMENT_SHADER))
        this.gl.linkProgram(p!)
        return p!
    }
    set_program(program:WebGLProgram){
        if(!this.current_program||program!==this.current_program){
            this.current_program=program
            this.gl.useProgram(program)
        }
    }

    clear() {
        this.gl.viewport(0, 0, this.canvas.width, this.canvas.height)
        this.gl.clearColor(this.background.r/255, this.background.g/255, this.background.b/255, 1)
        this.gl.clear(this.gl.COLOR_BUFFER_BIT |this.gl.DEPTH_BUFFER_BIT);
        this.gl.depthMask(true)
        this.gl.depthFunc(this.gl.LEQUAL)
        this.gl.enable(this.gl.BLEND)
        this.gl.blendFunc(this.gl.SRC_ALPHA, this.gl.ONE_MINUS_SRC_ALPHA)
        this.draw_calls=0
    }
    override set_background_color(color: Color): void {
        this.background=color
    }
}


export function fullCanvas(canvas: HTMLCanvasElement,maxRatio: number = 2,roundPixels: boolean = true): boolean {
    const cssWidth=self.innerWidth;
    const cssHeight=self.innerHeight;

    const ratio = Math.min(self.devicePixelRatio || 1, maxRatio);
    const width = roundPixels?Math.round(cssWidth*ratio):cssWidth*ratio;
    const height = roundPixels?Math.round(cssHeight*ratio):cssHeight*ratio;

    const resized = canvas.width !== width || canvas.height !== height;
    if (resized) {
        canvas.width = width;
        canvas.height = height;

        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${cssHeight}px`;
    }
    return resized;
}