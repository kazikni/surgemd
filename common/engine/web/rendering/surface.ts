import { v2, Vec2 } from "../../core/math/vec2.ts"
import { Color, ColorM } from "../../core/math/color.ts"
import { Matrix, matrix4 } from "../../core/math/matrix.ts"
import { type GLContext2D } from "./context.ts"
import { type GLTexture, type WebglRenderer } from "./renderer.ts"
import { Frame } from "../resources/resources.ts"
import { CamA, Container2DObject } from "../2d/base.ts"
import { cam_sort_callback } from "../2d/camera.ts"

export class Surface{
    renderer:WebglRenderer
    ctx:GLContext2D
    smooth:boolean

    size:Vec2=v2.zero()
    view:Vec2=v2.zero()
    matrix:Matrix=matrix4.identity()
    clear_color:Color=ColorM.rgba(0,0,0,0)

    texture?:GLTexture
    frame?:Frame

    constructor(renderer:WebglRenderer,smooth:boolean=true){
        this.renderer=renderer
        this.smooth=smooth
        this.ctx=renderer.create_context()
    }

    get max_size():number{
        return this.renderer.gl.getParameter(this.renderer.gl.MAX_TEXTURE_SIZE) as number
    }

    set_size(size:Vec2,view:Vec2=size){
        const max=this.max_size
        const w=Math.max(1,Math.min(max,Math.floor(size.x)))
        const h=Math.max(1,Math.min(max,Math.floor(size.y)))
        this.view=v2.clone(view)
        this.matrix=new Float32Array([
            2/view.x,0,0,0,
            0,2/view.y,0,0,
            0,0,2/1000,0,
            -1,-1,0,1,
        ])
        this.ctx.base_matrix=this.matrix
        if(this.texture&&this.size.x===w&&this.size.y===h)return
        this.texture?.free()
        this.size=v2(w,h)
        this.texture=this.renderer.create_texture(w,h,this.smooth)
        this.frame=new Frame(this.texture,[
            0,1,
            1,1,
            0,0,

            0,0,
            1,1,
            1,0,
        ])
        this.frame.frame_size=v2(w,h)
    }

    draw_object(obj:Container2DObject,matrix:Matrix=matrix4.identity()){
        const cam:CamA={
            matrix:[matrix,matrix,matrix,matrix],
            ctx:this.ctx,
            renderer:this.renderer,
            rect:{min:v2.zero(),max:v2.clone(this.view)},
            meter_size:100,
            sort_function:cam_sort_callback,
        }
        if(obj.dirty_reals){
            obj.update_real()
            obj.dirty_reals=false
        }
        obj.draw(cam)
    }
    render(clear:boolean=true,matrix?:Matrix){
        if(!this.texture)return
        const r=this.renderer
        const gl=r.gl
        r.unbind_texture()
        r.bind_texture(this.texture)
        if(clear){
            const c=this.clear_color
            gl.clearColor(c.r/255,c.g/255,c.b/255,c.a/255)
            gl.clear(gl.COLOR_BUFFER_BIT)
        }
        gl.enable(gl.BLEND)
        gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
        this.ctx.render(r,matrix)
        gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
        r.unbind_texture()
    }

    read_pixels(size:Vec2=this.size):Uint8ClampedArray<ArrayBuffer>{
        const w=Math.max(1,Math.min(this.size.x,Math.floor(size.x)))
        const h=Math.max(1,Math.min(this.size.y,Math.floor(size.y)))
        const pixels=new Uint8ClampedArray(new ArrayBuffer(w*h*4))
        if(!this.texture)return pixels
        const r=this.renderer
        r.unbind_texture()
        r.bind_texture(this.texture)
        r.gl.readPixels(0,0,w,h,r.gl.RGBA,r.gl.UNSIGNED_BYTE,pixels)
        r.unbind_texture()
        return pixels
    }
    to_image(size:Vec2=this.size):Promise<HTMLImageElement>{
        const w=Math.max(1,Math.min(this.size.x,Math.floor(size.x)))
        const h=Math.max(1,Math.min(this.size.y,Math.floor(size.y)))
        const pixels=this.read_pixels(v2(w,h))
        const header=122
        const buffer=new ArrayBuffer(header+pixels.length)
        const view=new DataView(buffer)
        view.setUint16(0,0x4d42,true)
        view.setUint32(2,buffer.byteLength,true)
        view.setUint32(10,header,true)
        view.setUint32(14,108,true)
        view.setInt32(18,w,true)
        view.setInt32(22,-h,true)
        view.setUint16(26,1,true)
        view.setUint16(28,32,true)
        view.setUint32(30,3,true)
        view.setUint32(34,pixels.length,true)
        view.setUint32(54,0x000000ff,true)
        view.setUint32(58,0x0000ff00,true)
        view.setUint32(62,0x00ff0000,true)
        view.setUint32(66,0xff000000,true)
        view.setUint32(70,0x73524742,true)
        new Uint8Array(buffer,header).set(pixels)
        const url=URL.createObjectURL(new Blob([buffer],{type:"image/bmp"}))
        return new Promise<HTMLImageElement>((resolve,reject)=>{
            const image=new Image()
            image.onload=()=>{
                URL.revokeObjectURL(url)
                resolve(image)
            }
            image.onerror=()=>{
                URL.revokeObjectURL(url)
                reject(new Error(`Surface image could not be decoded (${w}x${h})`))
            }
            image.src=url
        })
    }
    to_canvas_source(canvas:HTMLCanvasElement=document.createElement("canvas"),size:Vec2=this.size):Promise<HTMLCanvasElement>{
        const w=Math.max(1,Math.min(this.size.x,Math.floor(size.x)))
        const h=Math.max(1,Math.min(this.size.y,Math.floor(size.y)))
        canvas.width=w
        canvas.height=h
        canvas.getContext("2d")!.putImageData(new ImageData(this.read_pixels(v2(w,h)),w,h),0,0)
        return Promise.resolve(canvas)
    }

    free(){
        this.texture?.free()
        this.texture=undefined
        this.frame=undefined
        this.ctx.free()
    }
}