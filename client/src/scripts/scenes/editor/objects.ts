import { Angle, CircleCollider2D, Collider2D, ColliderGroup2D, ColorM, Definition, gel_events, Orientation, RectCollider2D, RotationMode, smrf, Stream, v2, Vec2 } from "common/engine/core.ts";
import { AnimatedSprite2D, Context2D, FrameSettings, Graphics2D, RGBAInput, Shadow2D, SettingDef, SMDE_Menu, Sprite2D, Vec2Input } from "common/engine/web.ts";
import { type Matrix } from "common/engine/core/math/matrix.ts";
import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { type BuildingDef } from "common/scripts/definitions/objects/buildings_base.ts";
import { object_instance_type, zIndexes } from "common/scripts/others/constants.ts";
import { GameObject } from "../../instances/gel.ts";
import { Obstacle } from "../../instances/objects/static_body/obstacle.ts";
import { Walls } from "../../instances/objects/static_body/walls.ts";
import { Decal } from "../../instances/objects/decal.ts";
import { type EditorScene } from "./scene.ts";

export const editor_events={
    draw:"editor_draw",
    encode:"editor_encode",
    decode:"editor_decode",
    properties:"editor_properties",
    update:"editor_update",
    move:"editor_move",
    select:"editor_select",
    unselect:"editor_unselect",
    export:"editor_export",
    reload:"editor_reload",
    spawn:"editor_spawn",
    menu:"editor_menu",
    children_modify:"editor_children_modify",
}

export type EditorObject=GameObject&{
    scene:EditorScene
    editor_def:EditorObjectDef
    editor_data:Record<string,any>
    editor_tree?:HTMLElement
    editor_parent?:EditorObject
    editor_children?:EditorObject[]
    editor_subtree?:SMDETree
    editor_hit(position:Vec2):boolean
}

export type EditorObjectDef=Definition&{
    name:string
    make:()=>GameObject
    data:()=>Record<string,any>
    components:ComponentDef<any>[]
    children?:boolean
    hidden?:boolean
}

export class EditorCustomObject extends GameObject{
    constructor(){
        super()
        this.instance_type=object_instance_type.editor_custom
    }
}

export function editor_clean(data:Record<string,any>):Record<string,any>{
    const ret:Record<string,any>={}
    for(const k in data){
        if(data[k]!==undefined&&data[k]!==null&&data[k]!=="")ret[k]=data[k]
    }
    return ret
}

function rect_contains(min:Vec2,max:Vec2,p:Vec2){
    return p.x>=Math.min(min.x,max.x)&&p.x<=Math.max(min.x,max.x)&&p.y>=Math.min(min.y,max.y)&&p.y<=Math.max(min.y,max.y)
}

function add_export_collider(building:BuildingDef,group:string,collider:Collider2D){
    const key=group==="spawn_collider"?"spawnCollider":"collider"
    const current=building[key]
    if(!current)building[key]=collider
    else if(current instanceof ColliderGroup2D)current.content.push(collider)
    else building[key]=new ColliderGroup2D(current,collider)
}

const collider_groups=["collider","spawn_collider"]
function write_group(stream:Stream,group:string){
    stream.write_uint8(Math.max(collider_groups.indexOf(group),0))
}
function read_group(stream:Stream){
    return collider_groups[stream.read_uint8()]??"collider"
}

const ColliderGroupInput:SettingDef={
    type:"enum",
    name:"Group",
    var:"group",
    options:[
        {name:"Collider",value:"collider"},
        {name:"Spawn Collider",value:"spawn_collider"},
    ]
}

export const ec_editor_object:ComponentDef<EditorObject>={
    id_string:"ec_editor_object",
    events:{
        [editor_events.move](delta:Vec2){
            const p=this.editor_data.position
            if(p)this.editor_data.position=v2.add(p,delta)
            for(const c of this.editor_children??[]){
                c.emit_event(editor_events.move,delta)
                c.emit_event(editor_events.update)
            }
        },
        [editor_events.draw](ctx:Context2D,matrix:Matrix,selected:boolean){
            if(!selected||this.collider.is_null())return
            ctx.begin_path()
            ctx.collider(this.collider)
            ctx.fill_color=ColorM.hex("#ff04")
            ctx.fill(matrix)
        },
    },
    methods:{
        editor_hit(position:Vec2){
            return !this.collider.is_null()&&this.collider.point_inside(position)
        }
    }
}

export const ec_floor_image:ComponentDef<EditorObject&{sprite:Sprite2D,shadow?:Shadow2D}>={
    id_string:"ec_floor_image",
    extensions:[ec_editor_object],
    events:{
        [gel_events.create](){
            this.sprite=new Sprite2D()
            this.scene.camera.add_object(this.sprite)
        },
        [gel_events.destroy](){
            this.shadow?.destroy()
            this.sprite.destroy()
        },
        [editor_events.properties](list:SettingDef[]){
            list.push(...FrameSettings,{type:"toggle",can_disable:true,name:"Create Shadow",var:"create_shadow"})
            return list
        },
        [editor_events.encode](stream:Stream){
            const d=this.editor_data
            stream.write_boolean_group2(
                d.image!==undefined,
                d.position!==undefined,
                d.rotation!==undefined,
                d.scale!==undefined,
                d.scale2!==undefined,
                d.layer!==undefined,
                d.tint!==undefined,
                d.alpha!==undefined,
                d.zIndex!==undefined,
                d.create_shadow!==undefined,
                d.hotspot!==undefined,
                d.visible!==undefined,
            )
            if(d.image!==undefined)stream.write_string(d.image)
            if(d.position!==undefined)stream.write_bpos2(d.position)
            if(d.rotation!==undefined)stream.write_float64(d.rotation)
            if(d.scale!==undefined)stream.write_float64(d.scale)
            if(d.scale2!==undefined)stream.write_bpos2(d.scale2)
            if(d.layer!==undefined)stream.write_int16(d.layer)
            if(d.tint!==undefined)stream.write_uint32(d.tint)
            if(d.alpha!==undefined)stream.write_uint8(d.alpha)
            if(d.zIndex!==undefined)stream.write_int16(d.zIndex)
            if(d.hotspot!==undefined)stream.write_bpos2(d.hotspot)
            if(d.create_shadow!==undefined||d.visible!==undefined)stream.write_boolean_group(!!d.create_shadow,!!d.visible)
        },
        [editor_events.decode](stream:Stream){
            const [image,position,rotation,scale,scale2,layer,tint,alpha,zIndex,create_shadow,hotspot,visible]=stream.read_boolean_group2()
            const d:Record<string,any>={}
            if(image)d.image=stream.read_string()
            if(position)d.position=stream.read_bpos2()
            if(rotation)d.rotation=stream.read_float64()
            if(scale)d.scale=stream.read_float64()
            if(scale2)d.scale2=stream.read_bpos2()
            if(layer)d.layer=stream.read_int16()
            if(tint)d.tint=stream.read_uint32()
            if(alpha)d.alpha=stream.read_uint8()
            if(zIndex)d.zIndex=stream.read_int16()
            if(hotspot)d.hotspot=stream.read_bpos2()
            if(create_shadow||visible){
                const [s,v]=stream.read_boolean_group()
                if(create_shadow)d.create_shadow=s
                if(visible)d.visible=v
            }
            this.editor_data=d
        },
        [editor_events.update](){
            const d=this.editor_data
            this.sprite.hotspot=v2.half_one
            this.sprite.scale=v2(2,2)
            this.sprite.rotation=0
            this.sprite.zIndex=zIndexes.BuildingsFloor3
            this.sprite.tint=ColorM.hex("#fff")
            this.sprite.set_frame({...d,image:d.image??"",layer:this.layer+(d.layer??0)},this.app.resources)
            if(d.create_shadow&&!this.shadow)this.shadow=this.scene.camera.lighting.create_shadow(this.sprite)
            else if(!d.create_shadow&&this.shadow){
                this.shadow.destroy()
                this.shadow=undefined
            }
        },
        [editor_events.draw](ctx:Context2D,matrix:Matrix,selected:boolean){
            if(!selected)return
            const r=this.sprite.get_rect()
            ctx.begin_path()
            ctx.rect(r.min,r.max)
            ctx.fill_color=ColorM.hex("#ff03")
            ctx.fill(matrix)
        },
        [editor_events.export](building:BuildingDef){
            building.floor_image??=[]
            building.floor_image.push(editor_clean(this.editor_data))
        },
    },
    methods:{
        editor_hit(position:Vec2){
            const r=this.sprite.get_rect()
            return !!this.sprite.frame&&rect_contains(r.min,r.max,position)
        }
    }
}

export const ec_floor_smrf:ComponentDef<EditorObject&{gfx:Graphics2D}>={
    id_string:"ec_floor_smrf",
    extensions:[ec_editor_object],
    events:{
        [gel_events.create](){
            this.gfx=new Graphics2D()
            this.gfx.initialize(this.scene.camera.ctx)
            this.scene.camera.add_object(this.gfx)
        },
        [gel_events.destroy](){
            this.gfx.destroy()
        },
        [editor_events.properties](list:SettingDef[]){
            list.push(
                {type:"text",name:"Content",var:"content",rows:8},
                {...Vec2Input,can_disable:true,name:"Position",var:"position"},
                {type:"input",can_disable:true,name:"Rotation",var:"rotation"},
                {type:"input",can_disable:true,name:"Scale",var:"scale"},
                {type:"input",can_disable:true,name:"zIndex",var:"zIndex"},
                {type:"input",can_disable:true,name:"Layer",var:"layer"},
            )
            return list
        },
        [editor_events.encode](stream:Stream){
            const d=this.editor_data
            stream.write_boolean_group(
                d.position!==undefined,
                d.rotation!==undefined,
                d.scale!==undefined,
                d.zIndex!==undefined,
                d.layer!==undefined,
            )
            stream.write_string(d.content??"",2)
            if(d.position!==undefined)stream.write_bpos2(d.position)
            if(d.rotation!==undefined)stream.write_float64(d.rotation)
            if(d.scale!==undefined)stream.write_float64(d.scale)
            if(d.zIndex!==undefined)stream.write_int16(d.zIndex)
            if(d.layer!==undefined)stream.write_int16(d.layer)
        },
        [editor_events.decode](stream:Stream){
            const [position,rotation,scale,zIndex,layer]=stream.read_boolean_group()
            const d:Record<string,any>={content:stream.read_string(2)}
            if(position)d.position=stream.read_bpos2()
            if(rotation)d.rotation=stream.read_float64()
            if(scale)d.scale=stream.read_float64()
            if(zIndex)d.zIndex=stream.read_int16()
            if(layer)d.layer=stream.read_int16()
            this.editor_data=d
        },
        [editor_events.update](){
            const d=this.editor_data
            this.gfx.zIndex=zIndexes.BuildingsFloor3
            this.gfx.transform_frame({...d,layer:this.layer+(d.layer??0)})
            this.gfx.ctx.clear()
            try{
                for(const cmd of smrf.parse(d.content??"").commands)this.gfx.ctx.execute_command(cmd)
            }catch(err){
                console.warn(err)
            }
            this.gfx.ctx.lock()
        },
        [editor_events.draw](ctx:Context2D,matrix:Matrix,selected:boolean){
            ctx.begin_path()
            ctx.circle(this.editor_data.position??v2.zero(),0.3)
            ctx.fill_color=ColorM.hex(selected?"#ff08":"#0af6")
            ctx.fill(matrix)
        },
        [editor_events.export](building:BuildingDef){
            const d=editor_clean(this.editor_data)
            building.floor_smrf??=[]
            building.floor_smrf.push({...d,content:smrf.parse(d.content??"")})
        },
    },
    methods:{
        editor_hit(position:Vec2){
            return v2.distance(position,this.editor_data.position??v2.zero())<=0.3
        }
    }
}

export const ec_rect_collider:ComponentDef<EditorObject>={
    id_string:"ec_rect_collider",
    extensions:[ec_editor_object],
    events:{
        [editor_events.properties](list:SettingDef[]){
            list.push(
                ColliderGroupInput,
                {...Vec2Input,name:"Min",var:"min"},
                {...Vec2Input,name:"Max",var:"max"},
            )
            return list
        },
        [editor_events.encode](stream:Stream){
            write_group(stream,this.editor_data.group)
            stream.write_bpos2(this.editor_data.min).write_bpos2(this.editor_data.max)
        },
        [editor_events.decode](stream:Stream){
            this.editor_data={group:read_group(stream),min:stream.read_bpos2(),max:stream.read_bpos2()}
        },
        [editor_events.move](delta:Vec2){
            this.editor_data.min=v2.add(this.editor_data.min,delta)
            this.editor_data.max=v2.add(this.editor_data.max,delta)
        },
        [editor_events.draw](ctx:Context2D,matrix:Matrix,selected:boolean){
            ctx.begin_path()
            ctx.rect(this.editor_data.min,this.editor_data.max)
            ctx.fill_color=ColorM.hex(selected?"#ff05":(this.editor_data.group==="spawn_collider"?"#0f06":"#f006"))
            ctx.fill(matrix)
        },
        [editor_events.export](building:BuildingDef){
            add_export_collider(building,this.editor_data.group,new RectCollider2D(this.editor_data.min,this.editor_data.max))
        },
    },
    methods:{
        editor_hit(position:Vec2){
            return rect_contains(this.editor_data.min,this.editor_data.max,position)
        }
    }
}

export const ec_circle_collider:ComponentDef<EditorObject>={
    id_string:"ec_circle_collider",
    extensions:[ec_editor_object],
    events:{
        [editor_events.properties](list:SettingDef[]){
            list.push(
                ColliderGroupInput,
                {...Vec2Input,name:"Position",var:"position"},
                {type:"input",name:"Radius",var:"radius"},
            )
            return list
        },
        [editor_events.encode](stream:Stream){
            write_group(stream,this.editor_data.group)
            stream.write_bpos2(this.editor_data.position).write_float64(this.editor_data.radius)
        },
        [editor_events.decode](stream:Stream){
            this.editor_data={group:read_group(stream),position:stream.read_bpos2(),radius:stream.read_float64()}
        },
        [editor_events.draw](ctx:Context2D,matrix:Matrix,selected:boolean){
            ctx.begin_path()
            ctx.circle(this.editor_data.position,this.editor_data.radius)
            ctx.fill_color=ColorM.hex(selected?"#ff05":(this.editor_data.group==="spawn_collider"?"#0f06":"#f006"))
            ctx.fill(matrix)
        },
        [editor_events.export](building:BuildingDef){
            add_export_collider(building,this.editor_data.group,new CircleCollider2D(this.editor_data.position,this.editor_data.radius))
        },
    },
    methods:{
        editor_hit(position:Vec2){
            return v2.distance(position,this.editor_data.position)<=this.editor_data.radius
        }
    }
}

export const ec_obstacle:ComponentDef<EditorObject&Obstacle&{editor_def_id?:string}>={
    id_string:"ec_obstacle",
    extensions:[ec_editor_object],
    events:{
        [editor_events.properties](list:SettingDef[]){
            list.push(
                {type:"input",name:"Definition",var:"def"},
                {type:"input",can_disable:true,name:"ID",var:"id"},
                {...Vec2Input,name:"Position",var:"position"},
                {type:"input",can_disable:true,name:"Rotation",var:"rotation"},
                {type:"input",can_disable:true,name:"Scale",var:"scale"},
                {type:"input",can_disable:true,name:"Layer",var:"layer"},
                {type:"input",can_disable:true,name:"Variation",var:"variation"},
            )
            return list
        },
        [editor_events.encode](stream:Stream){
            const d=this.editor_data
            stream.write_string(d.def??"")
                .write_bpos2(d.position??v2.zero())
                .write_boolean_group(
                    d.id!==undefined,
                    d.rotation!==undefined,
                    d.layer!==undefined,
                    d.variation!==undefined,
                    d.skin!==undefined,
                    d.scale!==undefined,
                    d.allow_biome_skin!==undefined,
                    !!d.allow_biome_skin,
                )
            if(d.id!==undefined)stream.write_id(d.id)
            if(d.rotation!==undefined)stream.write_float64(d.rotation)
            if(d.layer!==undefined)stream.write_int16(d.layer)
            if(d.variation!==undefined)stream.write_uint8(d.variation)
            if(d.skin!==undefined)stream.write_uint8(d.skin)
            if(d.scale!==undefined)stream.write_float64(d.scale)
        },
        [editor_events.decode](stream:Stream){
            const d:Record<string,any>={def:stream.read_string(),position:stream.read_bpos2()}
            const [id,rotation,layer,variation,skin,scale,allow_biome_skin,allow_biome_skin_value]=stream.read_boolean_group()
            if(id)d.id=stream.read_id()
            if(rotation)d.rotation=stream.read_float64()
            if(layer)d.layer=stream.read_int16()
            if(variation)d.variation=stream.read_uint8()
            if(skin)d.skin=stream.read_uint8()
            if(scale)d.scale=stream.read_float64()
            if(allow_biome_skin)d.allow_biome_skin=allow_biome_skin_value
            this.editor_data=d
        },
        [editor_events.update](){
            const d=this.editor_data
            if(this.editor_def_id!==undefined&&this.editor_def_id!==d.def){
                this.scene.rebuild_object(this)
                return
            }
            const def=this.app.definitions.obstacles.getFromStringSafe(d.def??"")
            if(!def)return
            if(this.editor_def_id===undefined){
                this.set_definition(def)
                if(this.health)this.health.dead=false
            }
            this.editor_def_id=d.def
            this.variation=d.variation??0
            this.rotation=d.rotation??0
            this.position=d.position??v2.zero()
            this.container.position=this.position
            this.container.layer=this.layer+(d.layer??0)
            if(def.rotation_mode===RotationMode.full)this.container.rotation=this.rotation
            else if(def.rotation_mode===RotationMode.limited)this.container.rotation=Angle.side2rad(this.rotation as Orientation)
            if(def.collider)this.physical.collider=def.collider.transform(undefined,undefined,undefined,this.rotation)
            this.scale=d.scale??1
            this.container.scale=v2(this.scale,this.scale)
            this.base_collider=this.physical.collider.transform(undefined,this.scale)
            this.update_frame()
        },
        [editor_events.export](building:BuildingDef){
            building.generate.obstacles??=[]
            building.generate.obstacles.push(editor_clean(this.editor_data) as {def:string,position:Vec2})
        },
    },
    methods:{
        editor_hit(position:Vec2){
            if(!this.collider.is_null())return this.collider.point_inside(position)
            return v2.distance(position,this.position)<=0.5
        }
    }
}


export const ec_decal:ComponentDef<EditorObject&Decal&{editor_decal_id?:string}>={
    id_string:"ec_decal",
    extensions:[ec_editor_object],
    events:{
        [editor_events.properties](list:SettingDef[]){
            list.push(
                {type:"input",name:"Definition",var:"def"},
                {...Vec2Input,name:"Position",var:"position"},
                {type:"input",can_disable:true,name:"Rotation",var:"rotation"},
                {type:"input",can_disable:true,name:"Scale",var:"scale"},
                {type:"input",can_disable:true,name:"Layer",var:"layer"},
                {...RGBAInput,can_disable:true,name:"Tint",var:"tint_color"},
                {type:"range",min:0,max:255,can_disable:true,name:"Tint Alpha",var:"tint_alpha"},
            )
            return list
        },
        [editor_events.encode](stream:Stream){
            const d=this.editor_data
            stream.write_string(d.def??"")
                .write_bpos2(d.position??v2.zero())
                .write_boolean_group(
                    d.rotation!==undefined,
                    d.scale!==undefined,
                    d.layer!==undefined,
                    d.tint_color!==undefined,
                    d.tint_alpha!==undefined,
                )
            if(d.rotation!==undefined)stream.write_float64(d.rotation)
            if(d.scale!==undefined)stream.write_float64(d.scale)
            if(d.layer!==undefined)stream.write_int16(d.layer)
            if(d.tint_color!==undefined)stream.write_uint32(d.tint_color)
            if(d.tint_alpha!==undefined)stream.write_uint8(d.tint_alpha)
        },
        [editor_events.decode](stream:Stream){
            const d:Record<string,any>={def:stream.read_string(),position:stream.read_bpos2()}
            const [rotation,scale,layer,tint_color,tint_alpha]=stream.read_boolean_group()
            if(rotation)d.rotation=stream.read_float64()
            if(scale)d.scale=stream.read_float64()
            if(layer)d.layer=stream.read_int16()
            if(tint_color)d.tint_color=stream.read_uint32()
            if(tint_alpha)d.tint_alpha=stream.read_uint8()
            this.editor_data=d
        },
        [editor_events.update](){
            const d=this.editor_data
            if(this.editor_decal_id!==d.def){
                this.editor_decal_id=d.def
                this.sprite?.destroy()
                this.sprite=undefined as unknown as Sprite2D
                const def=this.app.definitions.decals.getFromStringSafe(d.def??"")
                if(!def)return
                this.def=def
                const animated=def.assets?.frames!==undefined
                this.sprite=animated?new AnimatedSprite2D():new Sprite2D()
                if(animated)(this.sprite as AnimatedSprite2D).frames=def.assets!.frames!
                this.scene.camera.add_object(this.sprite)
            }
            if(!this.sprite)return
            this.position=d.position??v2.zero()
            this.rotation=d.rotation??0
            this.base_collider=this.def.collider??new CircleCollider2D(v2.zero(),0.5)
            this.sprite.set_frame({
                image:this.def.id_string,
                zIndex:zIndexes.Decals,
                position:this.position,
                rotation:this.rotation,
                hotspot:v2.half_one,
                layer:this.layer+(d.layer??0),
                scale:2,
            },this.app.resources)
            if(this.def.assets?.main)this.sprite.set_frame(this.def.assets.main,this.app.resources)
            this.sprite.tint=ColorM.number(d.tint_color??0xffffff)
            this.sprite.tint.a=d.tint_alpha??255
            if(d.scale!==undefined)this.sprite.scale=v2(d.scale,d.scale)
        },
        [editor_events.export](building:BuildingDef){
            const d=this.editor_data
            building.generate.decals??=[]
            building.generate.decals.push(editor_clean({
                def:d.def,
                position:d.position,
                rotation:d.rotation,
                scale:d.scale,
                layer:d.layer,
                tint:d.tint_color!==undefined||d.tint_alpha!==undefined?{color:d.tint_color??0xffffff,alpha:d.tint_alpha??255}:undefined,
            }) as {def:string,position:Vec2})
        },
    },
    methods:{
        editor_hit(position:Vec2){
            return !!this.sprite&&this.collider.point_inside(position)
        }
    }
}

function segment_distance(p:Vec2,a:Vec2,b:Vec2){
    const ab=v2.sub(b,a)
    const len=ab.x*ab.x+ab.y*ab.y
    const t=len===0?0:Math.max(0,Math.min(1,((p.x-a.x)*ab.x+(p.y-a.y)*ab.y)/len))
    return v2.distance(p,v2(a.x+ab.x*t,a.y+ab.y*t))
}
function points_of(segment:EditorObject):Vec2[]{
    return (segment.editor_children??[]).filter((c)=>c.editor_def.id_string==="wall_point").map((c)=>c.editor_data.position)
}
function segments_of(wall:EditorObject):Vec2[][]{
    return (wall.editor_children??[]).filter((c)=>c.editor_def.id_string==="wall_segment").map(points_of)
}
function hit_lines(lines:Vec2[][],p:Vec2,radius:number){
    for(const l of lines){
        for(let i=1;i<l.length;i++)if(segment_distance(p,l[i-1],l[i])<=radius)return true
    }
    return false
}
function draw_lines(ctx:Context2D,matrix:Matrix,lines:Vec2[][],color:string,width:number){
    ctx.begin_path()
    for(const l of lines){
        if(l.length===0)continue
        ctx.move_to(l[0].x,l[0].y)
        for(let i=1;i<l.length;i++)ctx.line_to(l[i].x,l[i].y)
    }
    ctx.stroke_color=ColorM.hex(color)
    ctx.line_width=width
    ctx.stroke(matrix)
}
function wall_of(obj?:EditorObject):EditorObject|undefined{
    while(obj&&obj.editor_def.id_string!=="wall")obj=obj.editor_parent
    return obj
}

export const ec_wall:ComponentDef<EditorObject&Walls>={
    id_string:"ec_wall",
    extensions:[ec_editor_object],
    events:{
        [editor_events.spawn](){
            const p:Vec2=this.editor_data.position??v2.zero()
            delete this.editor_data.position
            this.scene.spawn_object("wall_segment",{position:p},this)
        },
        [editor_events.menu](menu:SMDE_Menu){
            menu.add_option("Add Segment",()=>{
                this.scene.select(this.scene.spawn_object("wall_segment",{position:v2.maxDecimal(this.scene.camera.position,2)},this))
            })
        },
        [editor_events.properties](list:SettingDef[]){
            list.push(
                {type:"input",name:"Width",var:"width"},
                {type:"input",name:"Stroke Width",var:"stroke_width"},
                {...RGBAInput,name:"Tint",var:"tint"},
                {type:"toggle",can_disable:true,name:"No Collisions",var:"no_collisions"},
                {type:"toggle",can_disable:true,name:"No Projectiles Collision",var:"no_projectiles_collision"},
                {type:"toggle",can_disable:true,name:"Reflect Bullets",var:"reflect_bullets"},
            )
            return list
        },
        [editor_events.encode](stream:Stream){
            const d=this.editor_data
            stream.write_boolean_group2(
                d.no_collisions!==undefined,
                d.no_projectiles_collision!==undefined,
                d.reflect_bullets!==undefined,
                !!d.no_collisions,
                !!d.no_projectiles_collision,
                !!d.reflect_bullets,
            )
            stream.write_float64(d.width).write_float64(d.stroke_width).write_uint32(d.tint)
        },
        [editor_events.decode](stream:Stream){
            const [nc,npc,rb,nc_v,npc_v,rb_v]=stream.read_boolean_group2()
            const d:Record<string,any>={width:stream.read_float64(),stroke_width:stream.read_float64(),tint:stream.read_uint32()}
            if(nc)d.no_collisions=nc_v
            if(npc)d.no_projectiles_collision=npc_v
            if(rb)d.reflect_bullets=rb_v
            this.editor_data=d
        },
        [editor_events.update](){
            const lines=segments_of(this).filter((l)=>l.length>=2)
            this.set_wall(lines,this.editor_data.tint,this.editor_data.width,this.editor_data.stroke_width)
        },
        [editor_events.children_modify](){
            this.emit_event(editor_events.update)
        },
        [editor_events.draw](ctx:Context2D,matrix:Matrix,selected:boolean){
            if(selected)draw_lines(ctx,matrix,segments_of(this),"#ff08",(this.editor_data.width??0.3)+0.1)
        },
        [editor_events.export](building:BuildingDef){
            const d=editor_clean(this.editor_data)
            building.generate.walls??=[]
            building.generate.walls.push({...d,positions:segments_of(this).filter((l)=>l.length>=2).map((l)=>l.map((p)=>v2.clone(p)))})
        },
    },
    methods:{
        editor_hit(position:Vec2){
            return hit_lines(segments_of(this),position,(this.editor_data.width??0.3)/2+0.1)
        }
    }
}

export const ec_wall_segment:ComponentDef<EditorObject>={
    id_string:"ec_wall_segment",
    extensions:[ec_editor_object],
    events:{
        [editor_events.spawn](){
            const p:Vec2=this.editor_data.position??v2.zero()
            delete this.editor_data.position
            this.scene.create_object("wall_point",{position:v2.add(p,v2(-5,0))},undefined,this)
            this.scene.create_object("wall_point",{position:v2.add(p,v2(5,0))},undefined,this)
        },
        [editor_events.menu](menu:SMDE_Menu){
            menu.add_option("Add Point",()=>{
                const points=points_of(this)
                const last=points[points.length-1]
                this.scene.select(this.scene.create_object("wall_point",{position:last?v2.add(last,v2(1,0)):v2.maxDecimal(this.scene.camera.position,2)},undefined,this))
            })
        },
        [editor_events.children_modify](){
            this.editor_parent?.emit_event(editor_events.children_modify)
        },
        [editor_events.draw](ctx:Context2D,matrix:Matrix,selected:boolean){
            if(selected)draw_lines(ctx,matrix,[points_of(this)],"#ff08",(wall_of(this)?.editor_data.width??0.3)+0.1)
        },
    },
    methods:{
        editor_hit(position:Vec2){
            return hit_lines([points_of(this)],position,(wall_of(this)?.editor_data.width??0.3)/2+0.1)
        }
    }
}

export const ec_wall_point:ComponentDef<EditorObject>={
    id_string:"ec_wall_point",
    extensions:[ec_editor_object],
    events:{
        [editor_events.properties](list:SettingDef[]){
            list.push({...Vec2Input,name:"Position",var:"position"})
            return list
        },
        [editor_events.encode](stream:Stream){
            stream.write_bpos2(this.editor_data.position)
        },
        [editor_events.decode](stream:Stream){
            this.editor_data={position:stream.read_bpos2()}
        },
        [editor_events.update](){
            this.editor_parent?.emit_event(editor_events.children_modify)
        },
        [editor_events.draw](ctx:Context2D,matrix:Matrix,selected:boolean){
            ctx.begin_path()
            ctx.circle(this.editor_data.position,0.2)
            ctx.fill_color=ColorM.hex(selected?"#ff0c":"#fff8")
            ctx.fill(matrix)
        },
    },
    methods:{
        editor_hit(position:Vec2){
            return v2.distance(position,this.editor_data.position)<=0.3
        }
    }
}

export const editor_objects:EditorObjectDef[]=[
    {
        id_string:"floor_image",
        name:"Floor Image",
        make:()=>new EditorCustomObject(),
        data:()=>({image:"",position:v2.zero()}),
        components:[ec_floor_image],
    },
    {
        id_string:"floor_smrf",
        name:"Floor SMRF",
        make:()=>new EditorCustomObject(),
        data:()=>({content:"",position:v2.zero()}),
        components:[ec_floor_smrf],
    },
    {
        id_string:"rect_collider",
        name:"Rectangle Collider",
        make:()=>new EditorCustomObject(),
        data:()=>({group:"collider",min:v2(-1,-1),max:v2(1,1)}),
        components:[ec_rect_collider],
    },
    {
        id_string:"circle_collider",
        name:"Circle Collider",
        make:()=>new EditorCustomObject(),
        data:()=>({group:"collider",position:v2.zero(),radius:1}),
        components:[ec_circle_collider],
    },
    {
        id_string:"obstacle",
        name:"Obstacle",
        make:()=>new Obstacle(),
        data:()=>({def:"",position:v2.zero()}),
        components:[ec_obstacle],
    },
    {
        id_string:"decal",
        name:"Decal",
        make:()=>new Decal(),
        data:()=>({def:"",position:v2.zero()}),
        components:[ec_decal],
    },
    {
        id_string:"wall",
        name:"Wall",
        make:()=>new Walls(),
        data:()=>({width:0.4,stroke_width:0.15,tint:0xffffff}),
        components:[ec_wall],
        children:true,
    },
    {
        id_string:"wall_segment",
        name:"Wall Segment",
        make:()=>new EditorCustomObject(),
        data:()=>({}),
        components:[ec_wall_segment],
        children:true,
        hidden:true,
    },
    {
        id_string:"wall_point",
        name:"Wall Point",
        make:()=>new EditorCustomObject(),
        data:()=>({position:v2.zero()}),
        components:[ec_wall_point],
        hidden:true,
    },
]

export function building_to_string(b:BuildingDef):string{
    const lines:string[]=[`id_string:${JSON.stringify(b.id_string)}`]
    if(b.collider)lines.push(`collider:${b.collider.generate_code()}`)
    if(b.spawnCollider)lines.push(`spawnCollider:${b.spawnCollider.generate_code()}`)
    if(b.no_collisions!==undefined)lines.push(`no_collisions:${b.no_collisions}`)
    if(b.no_projectiles_collision!==undefined)lines.push(`no_projectiles_collision:${b.no_projectiles_collision}`)
    if(b.reflect_bullets!==undefined)lines.push(`reflect_bullets:${b.reflect_bullets}`)
    if(b.is_ghost!==undefined)lines.push(`is_ghost:${b.is_ghost}`)
    if(b.floor_image!==undefined)lines.push(`floor_image:${JSON.stringify(b.floor_image)}`)
    if(b.floor_smrf!==undefined)lines.push(`floor_smrf:${JSON.stringify(b.floor_smrf)}`)
    const generate:string[]=[]
    if(b.generate.obstacles!==undefined)generate.push(`obstacles:${JSON.stringify(b.generate.obstacles)}`)
    if(b.generate.walls!==undefined)generate.push(`walls:${JSON.stringify(b.generate.walls)}`)
    if(b.generate.decals!==undefined)generate.push(`decals:${JSON.stringify(b.generate.decals)}`)
    lines.push(`generate:{${generate.join(",")}}`)
    return `{${lines.join(",")}}`
}
