import { v2, RotationMode, Angle, Orientation, ColorM, Numeric, Stream, random, Collider2D, Color, Tween, CircleCollider2D } from "common/engine/core.ts";
import { Container2D, Shadow2D, Sprite2D } from "common/engine/web.ts";
import { ObstacleDef } from "common/scripts/definitions/objects/obstacles.ts";
import { object_instance_type, zIndexes } from "common/scripts/others/constants.ts";
import { StaticBody } from "./static_body.ts";
import { type DoorObstacle, obstacle_behaviors } from "./behaviors.ts";
import { type Human } from "../human/human.ts";

export function obstacle_rad(o:Obstacle){
    return o.def.rotation_mode===RotationMode.limited?Angle.side2rad(o.rotation as Orientation):o.rotation
}
export function GetObstacleBaseFrame(def:ObstacleDef,variation:number,skin:number=0):string{
    let spr=def.assets?.frame?.base??def.id_string
    if(def.assets?.frame?.variations&&(def.assets.frame.sprite_variations===undefined?true:def.assets.frame.sprite_variations))spr+=`_${variation}`
    const biome_skin=def.assets?.frame?.biome_skins?.[skin-1]
    if(biome_skin)spr+=`_${biome_skin}`
    return spr
}
export class Obstacle extends StaticBody{
    def!:ObstacleDef

    scale:number
    rotation:number

    variation:number
    skin:number

    health?:{
        dead:boolean
        value:number
    }
    container:Container2D
    sprite:Sprite2D
    shadow?:Shadow2D
    aditional_sprite:Sprite2D[]

    below:boolean=false
    below_collider?:Collider2D
    interactable:boolean=false
    alpha_tween?:Tween<Color>

    constructor(){
        super()

        this.instance_type=object_instance_type.obstacle
        this.rotation=0
        this.scale=1
        this.variation=0
        this.skin=0

        this.aditional_sprite=[]

        this.container=new Container2D()
        this.container.visible=false

        this.sprite=new Sprite2D()

        this.container.add_child(this.sprite)
    }

    on_create(){
        this.shadow=this.scene.camera.lighting.create_shadow(this.sprite)
        this.scene.camera.add_object(this.container)
    }
    on_destroy(){
        this.container.destroy()
    }
    on_layer_set(){
        this.container.layer=this.layer
    }

    override can_interact(user:Human):boolean{
        if(this.destroyed||this.health?.dead)return false
        if(!this.interactable&&!(this.def.interactDestroy&&this.health))return false
        return new CircleCollider2D(user.position,user.interaction_radius).colliding_with(this.collider)
    }
    override interaction_message():string{
        const tr=this.app.translation
        const obstacle=tr.get(this.def.tname??`objects.${this.def.id_string}`,{},this.def.name??this.def.id_string)
        const b=this.def.expanded_behavior
        if(!b||!this.interactable)return this.def.interactDestroy&&this.health&&!this.health.dead?tr.get("interact.obstacles.break",{obstacle}):""
        switch(b.type){
            case 0:{
                const open=(this as unknown as DoorObstacle).door?.open??0
                if(open!==0&&b.cant_close)return ""
                return tr.get(`interact.obstacles.door.${open===0?"open":"close"}`,{obstacle})
            }
            case 1:
                return tr.get("interact.obstacles.playaudio",{obstacle})
            case 2:
                return tr.get("interact.obstacles.scalable",{obstacle})
            case 3:
                return tr.get(`interact.obstacles.transform-into.${this.def.id_string}`,{obstacle},tr.get(this.def.interaction_tname??"interact.obstacles.use",{obstacle}))
            case 4:
                return tr.get("interact.obstacles.press",{obstacle})
            case 5:
                return tr.get("interact.obstacles.pickup",{obstacle})
        }
        return ""
    }
    can_below(col:Collider2D):boolean{
        return this.def.below!==undefined&&!this.health?.dead&&col.colliding_with(this.below_collider??this.collider)
    }
    set_below(below:boolean){
        if(this.below===below||!this.def.below)return
        this.alpha_tween?.kill()
        this.below=below
        this.alpha_tween=this.app.clock.add_tween({
            duration:this.def.below.duration??0.25,
            target:this.container.tint,
            to:{
                a:below?this.def.below.alpha:255
            }
        })
        if(this.shadow)this.shadow.visible=!below&&!this.health?.dead
    }
    set_definition(def:ObstacleDef):void{
        this.def=def
        this.below_targets=def.below?[this]:undefined
        if(this.def.health!==undefined&&!this.def.imortal){
            this.health={
                value:0,
                dead:true
            }
        }
        this.physical.no_collision=this.def.no_collision??false
        this.physical.no_projectiles_collision=this.def.no_projectiles_collision??false
        this.physical.reflect_projectiles=this.def.reflect_bullets??false
        this.physical.passable_by_projectiles=this.def.passable_by_bullets??false

        this.interactable=this.def.expanded_behavior!==undefined
        const behavior=this.def.expanded_behavior&&obstacle_behaviors[this.def.expanded_behavior.type]
        if(behavior)this.add_component(behavior)
        this.assets={
            particles:{images:[]},
            sounds:{}
        }
        if(def.assets?.sounds)this.set_hit_sounds_def(def.assets.sounds)
        if(def.assets?.particles)this.set_hit_particles_def(def.id_string,this.variation,def.assets.particles)
        for(const d of this.def.assets?.aditional_sprites??[]){
            const s=new Sprite2D()
            s.set_frame(d,this.app.resources)
            this.container.add_child(s)
            this.aditional_sprite.push(s)
        }
        this.update_frame()
    }
    die():void{
        if(!this.health||this.health.dead)return
        this.health.dead=true
        if(this.assets.sounds.break){
            this.app.sounds.play(this.assets.sounds.break,{
                position:this.position,
                max_distance:15,
                bus:"objects",
                reverbs:this.scene.get_reverb(this.layer)
            })
        }
        const ac=random.int(8,10)
        for(let i=0;i<ac;i++){
            this.add_own_particle(this.collider.random_point(),2,false)
        }
        this.update_frame()
    }
    update_frame():void{
        this.sprite.transform_frame({
            visible:true,
            tint:0xffffff,
            alpha:255,
            scale:2,
            hotspot:v2.half_one
        })
        if(this.def.assets?.frame?.transform)this.sprite.transform_frame(this.def.assets.frame.transform)
        this.sprite.matrix=undefined
        if(this.health?.dead){
            const frame=this.def.assets?.frame?.dead??this.def.id_string+"_dead"
            if(frame)this.sprite.frame=this.app.resources.get_frame(frame)
            this.container.zIndex=this.def.zIndex?.dead===undefined?zIndexes.DeadObstacles:this.def.zIndex?.dead
            for(const spr of this.aditional_sprite){
                spr.visible=false
            }
            if(this.def.assets?.frame?.dead_transform)this.sprite.transform_frame(this.def.assets?.frame.dead_transform)
            if(this.shadow)this.shadow.visible=false
        }else{
            this.sprite.frame=this.app.resources.get_frame(GetObstacleBaseFrame(this.def,this.variation,this.skin))
            this.container.zIndex=this.def.zIndex?.base===undefined?zIndexes.Obstacles1:this.def.zIndex?.base
            for(const spr of this.aditional_sprite){
                spr.visible=true
            }
            if(this.shadow)this.shadow.visible=true
        }
        const tid=this.def.assets?.frame?.tint_variations
        if(tid){
            const a=this.sprite.tint.a
            const color=ColorM.number(tid[Numeric.clamp(this.variation-1,0,tid.length)])
            if(this.assets.particles)this.assets.particles.tint=color
            this.sprite.tint=color
            this.sprite.tint.a=a
        }
        this.container.visible=true
    }

    on_decode_net(stream:Stream,full:boolean){
        const [dead,physical_dirty_part,physical_dirty]=stream.read_boolean_group()

        let frame_change=false
        if(full){
            this.set_definition(this.app.definitions.obstacles.getFromNumber(stream.read_uint16()))
            frame_change=true
        }
        if(dead){
            if(!this.def.keep_collision_on_die){
                this.physical.no_collision=true
            }
            this.physical.no_projectiles_collision=true
        }
        if(physical_dirty||full){
            this.variation=stream.read_uint8()
            this.skin=stream.read_uint8()
            this.rotation=stream.read_float32()
            this.position=stream.read_pos2()
            this.container.position=this.position
            if(this.def.rotation_mode===RotationMode.full){
                this.container.rotation=this.rotation
            }else if(this.def.rotation_mode===RotationMode.limited){
                this.container.rotation=Angle.side2rad(this.rotation as Orientation)
            }
            if(this.def.collider)this.physical.collider=this.def.collider.transform(undefined,undefined,undefined,this.rotation)
            frame_change=true
        }
        if(physical_dirty||physical_dirty_part||full){
            this.scale=stream.read_float32()
            this.container.scale=v2(this.scale,this.scale)
            this.base_collider=this.physical.collider.transform(undefined,this.scale)
            if(this.def.below?.collider)this.below_collider=this.def.below.collider.transform(this.position,this.scale)
        }

        if(this.health){
            if(dead&&!this.health.dead){
                this.die()
            }else if(!dead&&this.health.dead){
                this.health.dead=false
                this.physical.no_collision=this.def.no_collision
                this.physical.no_projectiles_collision=this.def.no_projectiles_collision
                frame_change=true
            }
            this.health.value=stream.read_float(0,1,1)
        }
        if(frame_change)this.update_frame()
    }
}