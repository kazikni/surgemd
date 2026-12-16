import { Collider2D, Color, ColorM, ease, random, Vec2 } from "common/engine/core.ts";
import { ABParticle2D, Sound } from "common/engine/web.ts";
import { HitParticlesDef, HitSoundsDef } from "common/scripts/definitions/utils.ts";
import { ObjectType, zIndexes } from "common/scripts/others/constants.ts";
import { Debug_Colliders, GraphicsDConfig } from "../../../main/config.ts";
import { GameObject } from "../../gel.ts";
import { c_draw_collider } from "../../components/draw.ts";
export interface BelowTarget{
    can_below(col:Collider2D):boolean
    set_below(below:boolean):void
}
export class StaticBody extends GameObject{
    below_targets?:BelowTarget[]
    physical:{
        no_collision?:boolean
        no_projectiles_collision?:boolean
        no_pathfinding_collision?:boolean
        passable_by_projectiles?:boolean
        reflect_projectiles?:boolean

        collider:Collider2D
    }
    assets!:{
        particles:{
            tint?:Color
            images:string[]
        }
        sounds:{
            hit?:Sound[]
            break?:Sound
        }
    }
    constructor(){
        super()
        this.object_type=ObjectType.StaticBody
        this.physical={
            collider:this.collider
        }
        this.assets={
            particles:{images:[]},
            sounds:{}
        }
        if(Debug_Colliders){
            this.add_component(c_draw_collider)
        }
    }
    add_own_particle(position:Vec2,force=1,small=false){
        const particles=this.assets.particles
        if(!particles||particles.images.length===0)return

        const angle=random.rad()
        const p=new ABParticle2D({
            frame:{
                image:random.choose(particles.images),
                layer:this.layer
            },
            position,
            speed:random.float(1,2)*force,
            angle,
            direction:random.rad(),
            life_time:random.float(1,2),
            zIndex:zIndexes.Particles,
            scale:small?random.float(0.2,0.5):random.float(0.5,1),
            tint:particles.tint,
            to:{
                speed:random.float(0.1,0.2),
                angle:angle+random.neg_float(0.1,3),
                tint:particles.tint===undefined?ColorM.default.transparent:ColorM.mult_rgba(particles.tint,1,1,1,0),
                tint_ease:ease.quarticIn
            }
        })
        this.scene.particles.add_particle(p)
    }
    on_hitted(position:Vec2,_critical=false){
        if(this.app.save.settings.get_var("graphics_particles")>=GraphicsDConfig.Normal){
            this.add_own_particle(position,1,true)
        }

        const sounds=this.assets.sounds.hit
        if(sounds&&sounds.length>0){
            this.app.sounds.play(random.choose(sounds),{
                position,
                max_distance:12,
                bus:"objects",
                reverbs:this.scene.get_reverb(this.layer)
            })
        }
    }
    set_hit_sounds_def(sounds:HitSoundsDef){
        this.assets.sounds={}
        if(sounds.hit){
            this.assets.sounds.hit=[]
            if(sounds.hit_variations){
                for(let i=1;i<=sounds.hit_variations;i++){
                    this.assets.sounds.hit.push(this.app.resources.get_sound(`${sounds.hit}_${i}`))
                }
            }else{
                this.assets.sounds.hit.push(this.app.resources.get_sound(sounds.hit))
            }
        }
        if(sounds.break){
            this.assets.sounds.break=this.app.resources.get_sound(sounds.break)
        }
    }
    set_hit_particles_def(id:string,variation:number,particles:HitParticlesDef){
        this.assets.particles={
            images:[]
        }

        const particle=particles.particle??`${id}_particle`
        if(particles.tint){
            this.assets.particles.tint=ColorM.number(
                typeof particles.tint==="number"?particles.tint:particles.tint[variation]
            )
        }

        if(particles.variations){
            for(let i=0;i<particles.variations;i++){
                this.assets.particles.images.push(`${particle}_${i+1}`)
            }
        }else{
            this.assets.particles.images.push(particle)
        }
    }
}