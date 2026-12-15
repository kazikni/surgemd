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

    render(clear:boolean=true){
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
        this.ctx.render(r)
        this.ctx.clear()
        gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
        r.unbind_texture()
    }

    read_pixels():Uint8ClampedArray<ArrayBuffer>{
        const pixels=new Uint8ClampedArray(new ArrayBuffer(this.size.x*this.size.y*4))
        if(!this.texture)return pixels
        const r=this.renderer
        r.unbind_texture()
        r.bind_texture(this.texture)
        r.gl.readPixels(0,0,this.size.x,this.size.y,r.gl.RGBA,r.gl.UNSIGNED_BYTE,pixels)
        r.unbind_texture()
        return pixels
    }

    to_canvas_source(canvas:HTMLCanvasElement=document.createElement("canvas")):Promise<HTMLCanvasElement>{
        canvas.width=this.size.x
        canvas.height=this.size.y
        canvas.getContext("2d")!.putImageData(new ImageData(this.read_pixels(),this.size.x,this.size.y),0,0)
        return Promise.resolve(canvas)
    }

    free(){
        this.texture?.free()
        this.texture=undefined
        this.frame=undefined
        this.ctx.free()
    }
}