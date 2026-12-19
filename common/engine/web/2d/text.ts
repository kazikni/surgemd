import { CamA, Container2DObject } from "./base.ts"
import { v2, Vec2 } from "../../core/math/vec2.ts"
import { Rect } from "../../core/math/geometry.ts"
import { Matrix, matrix4 } from "../../core/math/matrix.ts"
import { ColorM } from "../../core/math/color.ts"
import { BatcherContext2D } from "../rendering/context.ts"
import { type FontAtlas } from "../resources/resources.ts"

export class TextInstance2D extends Container2DObject{
    object_type="text2d"
    ctx:BatcherContext2D=new BatcherContext2D()
    matrix_index:number=0

    _main_matrix:Matrix=matrix4.identity()
    _local_rect:Rect={min:v2(0,0),max:v2(0,0)}
    _rect:Rect={min:v2(0,0),max:v2(0,0)}

    _built_tint=ColorM.rgba(0,0,0,0)
    dirty_content:boolean=true

    _font?:FontAtlas
    get font():FontAtlas|undefined{
        return this._font
    }
    set font(val:FontAtlas|undefined){
        if(val===this._font)return
        this._font=val
        this.set_dirty_content()
    }

    _text:string=""
    get text():string{
        return this._text
    }
    set text(val:string){
        if(val===this._text)return
        this._text=val
        this.set_dirty_content()
    }

    _size:number=1
    get size():number{
        return this._size
    }
    set size(val:number){
        if(val===this._size)return
        this._size=val
        this.set_dirty_content()
    }

    _hotspot:Vec2=v2(0,0)
    get hotspot():Vec2{
        return this._hotspot
    }
    set hotspot(val:Vec2){
        if(val.x===this._hotspot.x&&val.y===this._hotspot.y)return
        this._hotspot=v2.clone(val)
        this.set_dirty_content()
    }

    set_dirty_content(){
        this.dirty_content=true
        this.dirty_reals=true
    }

    get text_rect():Rect{
        return this._local_rect
    }

    rebuild(){
        this.dirty_content=false
        ColorM.set1(this._built_tint,this._real_tint)
        this.ctx.clear()
        if(this._font&&this._text){
            this.ctx.fill_color=this._real_tint
            this._local_rect=this.ctx.text(this._text,this._font,this._size,v2.zero,this._hotspot)
        }else{
            this._local_rect={min:v2(0,0),max:v2(0,0)}
        }
        this.ctx.lock()
    }

    override update_real():void{
        super.update_real()
        const t=this._real_tint,b=this._built_tint
        if(this.dirty_content||t.r!==b.r||t.g!==b.g||t.b!==b.b||t.a!==b.a)this.rebuild()
        matrix4.m.transform_2d(this._main_matrix,this._real_position,this._real_scale,this._real_rotation)
        if(this._real_matrix)matrix4.m.mul(this._main_matrix,this._main_matrix,this._real_matrix)
        const m=this._main_matrix
        const r=this._local_rect
        let minx=Infinity,miny=Infinity,maxx=-Infinity,maxy=-Infinity
        for(let i=0;i<4;i++){
            const x=i&1?r.max.x:r.min.x
            const y=i&2?r.max.y:r.min.y
            const px=m[0]*x+m[4]*y+m[12]
            const py=m[1]*x+m[5]*y+m[13]
            if(px<minx)minx=px
            if(px>maxx)maxx=px
            if(py<miny)miny=py
            if(py>maxy)maxy=py
        }
        this._rect.min.x=minx
        this._rect.min.y=miny
        this._rect.max.x=maxx
        this._rect.max.y=maxy
    }

    override get_rect():Rect{
        return this._rect
    }

    override on_destroy(){
        this.ctx.free()
    }

    draw(cam:CamA){
        this.draw_super(cam)
        if(!this._font||!this._text)return
        cam.ctx.draw_batcher(this.ctx.batcher,matrix4.mul(cam.matrix[this.matrix_index],this._main_matrix))
    }
}
