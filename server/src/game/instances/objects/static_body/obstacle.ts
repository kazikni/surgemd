import { type DamageParams } from "../projectile/projectile.ts";
import { Angle, CircleCollider2D, Numeric, Orientation, random, RotationMode, Stream, v2, Vec2 } from "common/engine/core.ts";
import { ObstacleDef } from "common/scripts/definitions/objects/obstacles.ts";
import { LootData, MinimapObjectType, object_instance_type } from "common/scripts/others/constants.ts";
import { type Inventory } from "../human/inventory/inventory.ts";
import { type Human } from "../human/human.ts";
import { type Loot } from "../loot.ts"
import { StaticBody } from "./static_body.ts";
import { obstacle_behaviors, obstacle_events } from "./behaviors.ts";
import { type Decal } from "../decal.ts";

export function obstacle_rad(o:Obstacle){
    return o.def.rotation_mode===RotationMode.limited?Angle.side2rad(o.rotation as Orientation):o.rotation
}
export class Obstacle extends StaticBody{
    override physical:{
        dirty:boolean
        dirty_part:boolean
    }&StaticBody["physical"]
    def!:ObstacleDef

    scale:number
    rotation:number

    variation:number
    skin:number

    health?:{
        dead:boolean
        value:number
    }

    max_scale:number=1
    loot:LootData[]

    interactable:boolean=false

    decal?:Decal

    constructor(){
        super()
        this.physical={
            collider:this.collider,
            dirty_part:true,
            dirty:true,
        }
        this.instance_type=object_instance_type.obstacle
        this.rotation=0
        this.scale=1
        this.variation=0
        this.skin=0
        this.loot=[]
        this.allow_net_update=true
    }
    on_create(args:{def:ObstacleDef}){
        if(args?.def)this.set_definition(args.def)
    }
    set_definition(def:ObstacleDef):void{
        this.def=def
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
        this.physical.no_spawn_collision=this.def.no_spawn_collision
        this.physical.no_pathfinding_collision=this.def.no_pathfinding_collision
        const behavior=this.def.expanded_behavior&&obstacle_behaviors[this.def.expanded_behavior.type]
        if(behavior)this.add_component(behavior)
    }
    die(params:DamageParams){
        if(!this.health||this.health.dead)return
        this.health.dead=true
        for(const l of this.loot){
            const loot=this.scene.add_object(this.scene.make_object(object_instance_type.loot)!,this.layer,undefined,{data:l,position:v2.add(this.position,random.random_in_circle(0.3))}) as Loot
            loot.push(random.float(0.5,2),random.rad())
        }
        this.loot.length=0
        if(this.def.onDestroyExplosion){
            this.scene.add_object(this.scene.make_object(object_instance_type.explosion),this.layer,undefined,{position:this.position,owner:params.owner,def:this.app.definitions.explosions.getFromString(this.def.onDestroyExplosion),source:this.def})
        }
        if(!this.def.keep_collision_on_die){
            this.physical.no_collision=true
            this.physical.no_projectiles_collision=true
        }
        this.reset_scale()
        this.set_dirty_part()
        this.emit_event(obstacle_events.die,params)
    }
    damage(params:DamageParams):void{
        if(!this.health||this.health.dead||this.def.imortal)return
        if((this.def.resistence??0)>(params.resistence??0))return
        this.health.value=Math.max(this.health.value-params.amount,0)
        if(this.health.value<=0){
            this.die(params)
            ;(params.owner as {inventory?:Inventory}|undefined)?.inventory?.emit_event("obstacle_destroy",{obstacle:this,human:params.owner})
        }else{
            this.reset_scale()
        }
        this.set_dirty_part()
    }
    load_loot():void{
        this.loot.length=0
        if(this.def.loot_table)this.loot.push(...this.scene.mode.get_loot(this.def.loot_table))
    }
    can_interact(user:Human):boolean{
        if(this.destroyed||this.health?.dead)return false
        if(!this.interactable&&!(this.def.interactDestroy&&this.health))return false
        return new CircleCollider2D(user.position,user.interaction.radius).colliding_with(this.collider)
    }
    on_interact(user:Human):void{
        if(this.def.interactDestroy){
            this.die({amount:9999,owner:user})
            return
        }
        this.emit_event(obstacle_events.interact,user)
    }
    init(rotation?:number,scale?:number,variation?:number,parent_side?:number,skin?:number):void{
        if(this.def.rotation_mode===RotationMode.limited){
            this.rotation=rotation===undefined?random.int(0,3):Angle.add_orientation(rotation as Orientation,(parent_side??0) as Orientation)
            if(this.def.collider)this.physical.collider=this.def.collider.transform(undefined,undefined,undefined,this.rotation)
        }else{
            this.rotation=rotation??random.rad()
            if(this.def.collider)this.physical.collider=this.def.collider
        }

        if(variation){
            this.variation=variation
        }else if(this.def.assets?.frame?.variations){
            this.variation=Numeric.clamp(random.int(1,this.def.assets.frame.variations+1),1,this.def.assets.frame.variations)
        }

        if(skin)this.skin=skin

        this.max_scale=scale??(this.def.scale?.min&&this.def.scale.max?random.float(this.def.scale.min,this.def.scale.max):1)

        this.base_collider=this.physical.collider
        this.emit_event(obstacle_events.init)

        if(this.health){
            this.health.dead=false
            this.health.value=this.def.health!
        }

        this.reset_scale()
        this.load_loot()

        if(this.scene.map.minimap&&!this.def.invisible_on_map){
            this.scene.map.minimap.id[this.id]={
                type:MinimapObjectType.Obstacle,
                def:this.def.id_number!,
                layer:this.layer,
                position:this.position,
                rotation:this.def.rotation_mode===RotationMode.limited?Angle.side2rad(this.rotation as Orientation):this.def.rotation_mode===RotationMode.full?this.rotation:0,
                scale:this.scale,
                variation:this.variation,
                skin:this.skin,
            }
        }
    }

    on_destroy(){
        if(this.scene.map.minimap?.id?.[this.id])delete this.scene.map.minimap.id[this.id]
    }
    set_skin(skin:string):void{
        this.skin=(this.def.assets?.frame?.biome_skins?.indexOf(skin)??-1)+1
        const minimap=this.scene.map.minimap?.id[this.id]
        if(minimap?.type===MinimapObjectType.Obstacle)minimap.skin=this.skin
        this.physical.dirty=true
    }
    set_position(position:Vec2,allow_biome_skin:boolean=false):void{
        this.position=position
        this.reset_scale()
        this.physical.dirty=true
        if(this.def.decal){
            this.scene.add_object(this.scene.make_object(object_instance_type.decal),this.layer,undefined,{
                position:this.position,
                rotation:obstacle_rad(this),
                def:this.app.definitions.decals.getFromString(this.def.decal.def),
                tint:this.def.decal.tint,
                scale:this.def.decal.scale
            })
        }
        if(allow_biome_skin&&this.def.assets?.frame?.biome_skins){
            const biome=this.scene.map.biome
            if(biome.skin_chance===undefined||biome.skin_chance<=Math.random()){
                const replace=biome.skins_replace?.[this.def.id_string]
                this.set_skin((Array.isArray(replace)?random.choose(replace):replace)??biome.skin??"")
            }
        }
    }
    reset_scale(){
        let scale=this.max_scale
        if(this.physical.collider&&this.def.scale&&this.health){
            const destroyScale = (this.def.scale.destroy ?? 1)*this.max_scale;
            scale=Math.max(this.health.value/this.def.health!*(this.max_scale-destroyScale)+destroyScale,0)
            this.set_dirty_part()
            this.physical.dirty_part=true
        }
        
        this.scale=scale

        this.base_collider=this.physical.collider.transform(undefined,this.scale)
        if(this.def.spawnCollider){
            this.physical.spawn_collider=this.def.rotation_mode===RotationMode.limited?this.def.spawnCollider.transform(undefined,undefined,undefined,this.rotation):this.def.spawnCollider
            this.physical.spawn_collider=this.physical.spawn_collider.transform(undefined,scale)
        }
        this.update_collider()
    }
    on_net_update(){
        this.physical.dirty_part=false
        this.physical.dirty=false
    }
    on_encode_net(stream:Stream,full:boolean){
        stream.write_boolean_group(this.health?.dead??false,this.physical.dirty_part,this.physical.dirty)
        if(full){
            stream.write_uint16(this.def.id_number!)
        }
        if(full||this.physical.dirty){
            stream.write_uint8(this.variation)
            stream.write_uint8(this.skin)
            stream.write_float32(this.rotation)
            stream.write_pos2(this.position)
        }
        if(full||this.physical.dirty||this.physical.dirty_part){
            stream.write_float32(this.scale)
        }
        if(this.health){
            stream.write_float(this.health.value/this.def.health!,0,1,1)
        }
    }

    on_encode_checkpoint(stream:Stream){
        stream.write_string(this.def.id_string,1)
        stream.write_uint8(this.variation)
        stream.write_uint8(this.skin)
        stream.write_float32(this.rotation)
        stream.write_float32(this.max_scale)
        stream.write_pos2(this.position)
        stream.write_boolean_group(this.health!==undefined,this.health?.dead??false)
        if(this.health)stream.write_float32(this.health.value)
    }
    on_decode_checkpoint(stream:Stream){
        this.set_definition(this.app.definitions.obstacles.getFromString(stream.read_string(1)))
        const variation=stream.read_uint8()
        const skin=stream.read_uint8()
        const rotation=stream.read_float32()
        const max_scale=stream.read_float32()
        const position=stream.read_pos2()
        const [has_health,dead]=stream.read_boolean_group()
        const health=has_health?stream.read_float32():undefined
        this.init(rotation,max_scale,variation,undefined,skin)
        if(this.health&&health!==undefined){
            this.health.value=health
            this.health.dead=dead
        }
        this.set_position(position)
    }
}