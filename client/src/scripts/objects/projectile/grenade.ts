import { CircleCollider2D, ColorM, matrix4, Numeric, type Particle2D, type ParticlesEmitter2D, random, Stream, v2, v2m } from "common/engine/core.ts";
import { ABParticle2D, Sprite2D } from "common/engine/web.ts";
import { type GrenadeDef } from "common/scripts/definitions/items/grenades.ts";
import { object_instance_type, ObjectType, zIndexes } from "common/scripts/others/constants.ts";
import { FloorKind, Floors, FloorType } from "common/scripts/others/terrain.ts";
import { GameObject } from "../../main/gel.ts";

export class Grenade extends GameObject{
    def!:GrenadeDef
    sprite=new Sprite2D()
    particles_spawner?:ParticlesEmitter2D<Particle2D>
    zpos:number=0
    dest_z:number=0
    rotation:number=0

    constructor(){
        super()
        this.object_type=ObjectType.Grenade
        this.instance_type=object_instance_type.grenade
        this.allow_tick=true
        this.sprite.hotspot=v2.half_one
        this.sprite.visible=false
    }

    on_create(){
        this.scene.camera.add_object(this.sprite)
    }
    on_layer_set(){
        this.sprite.layer=this.layer
    }
    on_destroy(){
        this.sprite.destroy()
        if(this.particles_spawner)this.particles_spawner.destroyed=true
    }

    set_definition(def:GrenadeDef){
        if(this.def)return
        this.def=def
        this.base_collider=new CircleCollider2D(v2(0,0),def.radius)
        this.sprite.zIndex=def.z_index_air??zIndexes.GrenadeAir1
        this.sprite.set_frame(def.frames.world,this.app.resources)
        this.sprite.scale.x=this.def.zBaseScale
        this.sprite.scale.y=this.def.zBaseScale
        this.sprite.visible=true
        if(!def.particles)return
        const p=def.particles
        this.particles_spawner=this.scene.particles.add_emiter({
            delay:p.delay,
            particle:()=>{
                const ang=random.rad()
                const col=ColorM.number(p.tint)
                const col2=ColorM.clone(col)
                col2.a=0
                const pos=v2.rotate_RadAngle(p.spawn,this.sprite.rotation)
                v2m.add(pos,pos,this.sprite.position)
                return new ABParticle2D({
                    direction:ang,
                    frame:p.frame,
                    life_time:random.random1(p.lifetime),
                    position:pos,
                    speed:random.random1(p.speed),
                    tint:col,
                    angle:ang,
                    scale:0.01,
                    zIndex:zIndexes.Particles,
                    layer:this.layer,
                    to:{scale:1,tint:col2},
                })
            },
            enabled:false,
        }) as ParticlesEmitter2D<Particle2D>
        this.app.clock.add_timeout(()=>{
            if(this.particles_spawner)this.particles_spawner.enabled=true
        },p.spawn_delay??0)
        if(this.def.parralax!==undefined&&this.app.save.settings.get_var("graphics_perspective")){
            this.sprite.propertys={no_layer_parallax:true}
        }
    }

    on_tick(dt:number){
        if(!this.def)return
        if(this.scene.global_interpolation!==undefined){
            v2m.lerp(this.sprite.position,this.position,this.scene.global_interpolation)
            this.sprite.rotation=Numeric.lerp_rad(this.sprite.rotation,this.rotation,this.scene.global_interpolation)
            this.zpos=Numeric.lerp(this.zpos,this.dest_z,this.scene.global_interpolation)
        }
        if(this.def.parralax!==undefined&&this.app.save.settings.get_var("graphics_perspective")){
            this.sprite.matrix=matrix4.parallax_2d(this.scene.camera.position,1+(this.def.parralax*this.zpos))
        }else{
            const s=(this.def.zBaseScale+(this.def.zScaleAdd*this.zpos))*2
            this.sprite.scale=v2(s,s)
        }
        const air=this.def.z_index_air??zIndexes.GrenadeAir1
        if(this.zpos===0){
            if(this.sprite.zIndex===air)this.land()
            this.sprite.zIndex=zIndexes.GrenadeGround
            this.sprite.matrix=undefined
        }else{
            this.sprite.zIndex=air
        }
    }

    land(){
        const map=this.scene.map
        const floor=Floors[map.terrain.get_floor_type(this.position,this.layer,FloorType.Void) as FloorType]
        if(floor?.footstep_sounds?.length){
            this.app.sounds.play(this.app.resources.get_sound(random.choose(floor.footstep_sounds)),{
                position:this.position,
                max_distance:15,
                volume:0.4,
                bus:"objects",
                reverbs:this.scene.get_reverb(this.layer)
            })
        }
        if(floor?.floor_kind===FloorKind.Liquid){
            this.scene.particles.add_particle(new ABParticle2D({
                direction:0,
                frame:{image:"riple",hotspot:v2.half_one,zIndex:zIndexes.Decals,layer:this.layer,scale:0},
                life_time:0.5,
                position:this.position,
                speed:0,
                to:{scale:3,tint:ColorM.default.transparent},
            }))
        }
        this.sprite.zIndex=zIndexes.GrenadeGround
    }
    on_decode_net(stream:Stream,full:boolean){
        this.position=stream.read_pos2()
        this.rotation=stream.read_rad()
        this.dest_z=stream.read_float(0,1,1)
        if(full||this.scene.global_interpolation===undefined){
            this.sprite.position=this.position
            this.sprite.rotation=this.rotation
            this.zpos=this.dest_z
        }
        if(full){
            this.set_definition(this.app.definitions.grenades.getFromNumber(stream.read_uint16()))
            stream.read_id()
        }
    }
}
