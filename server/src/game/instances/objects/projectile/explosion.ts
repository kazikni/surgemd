import { CircleCollider2D, random, Stream, v2, v2m, Vec2 } from "common/engine/core.ts";
import { type ExplosionDef } from "common/scripts/definitions/objects/explosions.ts";
import { object_instance_type, ObjectType } from "common/scripts/others/constants.ts";
import { DamageReason } from "common/scripts/definitions/utils.ts";
import { FloorKind, Floors, FloorType } from "common/scripts/others/terrain.ts";
import { type SimObject } from "../../../main/base.ts";
import { type Human } from "../human/human.ts";
import { type Loot } from "../loot.ts";
import { type StaticBody } from "../static_body/static_body.ts";
import { type Bullet } from "./bullet.ts";
import { type Grenade } from "./grenade.ts";
import { type DamageParams, Projectile } from "./projectile.ts";

export class Explosion extends Projectile{
    def!:ExplosionDef
    delay:number=0.1
    exploded_base:boolean=false
    parent_velocity?:Vec2

    constructor(){
        super()
        this.object_type=ObjectType.Explosion
        this.instance_type=object_instance_type.explosion
        this.allow_tick=true
        this.allow_checkpoint=false
        this.net_sync_deletion=false
    }

    override on_create(args:{def:ExplosionDef,parent_velocity?:Vec2}){
        super.on_create(args)
        this.def=args.def
        this.parent_velocity=args.parent_velocity
        this.base_collider=new CircleCollider2D(v2(0,0),args.def.size.end)
    }

    on_tick(dt:number){
        this.explode_base()
        if(this.delay<=0)this.explode_damage()
        else this.delay-=dt
    }

    explode_base(){
        if(this.exploded_base)return
        this.exploded_base=true
        for(let i=0;i<(this.def.bullet?.count??0);i++){
            const b:Bullet=this.scene.add_object(this.scene.make_object(object_instance_type.bullet),this.layer,undefined,{
                position:v2.clone(this.position),
                owner:this.owner,
                source:this.source,
                critical:Math.random()<=this.scene.mode.rules.humans.critical_chance,
                def:this.def.bullet!.def,
            })
            b.hit_owner=true
            b.set_direction(random.rad())
        }
        const particles=this.def.synced_particles
        if(particles){
            const def=this.app.definitions.synced_particles.getFromString(particles.def)
            const spawn=()=>this.scene.add_object(this.scene.make_object(object_instance_type.synced_particle),this.layer,undefined,{position:v2.clone(this.position),def,owner:this.owner})
            if(particles.creator){
                let left=particles.count
                const step=()=>{
                    spawn()
                    if(--left>0)this.app.clock.add_timeout(step,particles.creator_time??0.2)
                }
                step()
            }else{
                for(let i=0;i<particles.count;i++)spawn()
            }
        }
        const liquid=Floors[this.scene.map.terrain.get_floor_type(this.position,this.layer,this.scene.map.default_floor) as FloorType]?.floor_kind===FloorKind.Liquid
        const decal=liquid?this.def.liquid_decal:this.def.decal
        if(decal){
            this.scene.add_object(this.scene.make_object(object_instance_type.decal),this.layer,undefined,{
                position:this.position,
                def:this.app.definitions.decals.getFromString(decal.def),
                tint:decal.tint,
                scale:decal.scale,
            })
        }
    }

    explode_damage(){
        const objs=(this.manager.cells.collider_get_objects(this.collider,this.layer) as SimObject[]).filter((o)=>o.id!==this.id&&this.collider.colliding_with(o.collider))
        objs.sort((a,b)=>v2.distanceSquared(this.position,a.position)-v2.distanceSquared(this.position,b.position))
        const blocks:SimObject[]=[]
        const size=this.def.size
        const push_force=this.def.push_force??15
        for(const obj of objs){
            const dist=v2.distance(this.position,obj.position)
            let damage=0
            if(dist<=size.end){
                damage=this.def.damage
                if(dist>size.begin)damage*=1-((dist-size.begin)/(size.end-size.begin))
            }
            const block_factor=blocks.some((b)=>b.collider.overlap_line(this.position,obj.position))?0:1
            damage*=block_factor
            const force=Math.max(0,(size.end-dist)/size.end)*push_force*block_factor
            const params:DamageParams={
                amount:damage,
                source:this.source,
                reason:DamageReason.Explosion,
                owner:this.owner,
                position:v2.clone(obj.position),
                critical:false,
                direction:v2.lookTo(obj.position,this.position),
                penetration:1,
            }
            switch(obj.object_type){
                case ObjectType.StaticBody:
                    if(damage>0){
                        params.amount*=this.def.obstacle_mult??1
                        ;(obj as StaticBody&{damage?(p:DamageParams):void}).damage?.(params)
                    }
                    if(!(obj as StaticBody).physical.no_collision)blocks.push(obj)
                    break
                case ObjectType.Human:
                    if(damage>0)(obj as Human).damage(params)
                    break
                case ObjectType.Loot:
                    if(damage>0)(obj as Loot).push(force,v2.lookTo(this.position,obj.position))
                    break
                case ObjectType.Grenade:{
                    if(damage<=0)break
                    const g=obj as Grenade
                    const resistence=g.def.push_force_resistence??0.75
                    if(resistence){
                        g.push(force*resistence,v2.lookTo(this.position,obj.position),0)
                        g.angular_velocity=random.neg_float(2,10)
                    }
                    if(!g.def.zindex_set_resistence){
                        g.zpos=random.float(0.3,1)
                        g.zpos_speed=0
                    }
                    break
                }
            }
        }
        if(this.def.projectiles){
            const gdef=this.app.definitions.grenades.getFromString(this.def.projectiles.def)
            for(let i=0;i<this.def.projectiles.count;i++){
                const p:Grenade=this.scene.add_object(this.scene.make_object(object_instance_type.grenade),this.layer,undefined,{
                    position:v2.clone(this.position),
                    def:gdef,
                    owner:this.owner,
                })
                p.zpos=0.5
                p.zpos_speed=1.5
                p.velocity=v2.random(-this.def.projectiles.speed,this.def.projectiles.speed)
                p.angular_velocity=random.neg_value(this.def.projectiles.angSpeed+(Math.random()*this.def.projectiles.randomAng))
                if(this.parent_velocity)v2m.add(p.velocity,p.velocity,this.parent_velocity)
            }
        }
        this.destroy()
    }

    on_encode_net(stream:Stream){
        stream.write_pos2(this.position)
        .write_float(this.def.size.end,0,50,3)
        .write_uint16(this.def.id_number!)
    }
}
