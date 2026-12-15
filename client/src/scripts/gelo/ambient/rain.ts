import { Angle, ColorM, ease, FrameDef, gel_events, GELComponent, Numeric, ParticlesEmitter2D, random, Random1, Stream, v2, v2m } from "common/engine/core.ts";
import { ABParticle2D, ClientParticle2D, RainParticle2D, SoundController, Sprite2D } from "common/engine/web.ts";
import { gelo_instance_type, Layers, zIndexes } from "common/scripts/others/constants.ts";
import { type GameGELO, type GameScene } from "../../main/gel.ts";
import { type Application } from "../../main/app.ts";
import { CC_Ambient } from "./ambient.ts";
export interface FogParticle2Config{
    frame:FrameDef
    on_tick?(dt:number):void

    scale?:{
        value:Random1
        time:number
    }
    rotation_add?:number
    tint?:{
        start:number
        end:number
        time:number
    }
    direction_speed:number
}
export class FogParticle2D extends ClientParticle2D{
    ticks=0
    config:FogParticle2Config
    sprite:Sprite2D=new Sprite2D()

    dest_scale?:number
    direction:number=0

    lifetime:number=random.float(20,80)
    
    constructor(config:FogParticle2Config){
        super()
        this.config=config
        this.position=this.sprite._position
    }
    override update(dt: number): void {
        this.position=this.sprite.position
        if(this.config.scale!==undefined){
            if(this.dest_scale===undefined||Math.abs(this.sprite.scale.x-this.dest_scale)<=0.001)this.dest_scale=random.random1(this.config.scale.value)
            this.sprite.scale.x=Numeric.lerp(this.sprite.scale.x,this.dest_scale,Numeric.dt_expo_inter(this.config.scale.time,dt))
            this.sprite.scale.y=this.sprite.scale.x
        }
        if(this.config.rotation_add!==undefined)this.sprite.rotation=Angle.loop_rad(this.sprite.rotation+this.config.rotation_add*dt)
        this.direction=Angle.loop_rad(this.direction+this.config.direction_speed*dt)
        v2m.add(this.sprite.position,this.sprite.position,v2.from_RadAngle(this.direction,random.float(2,6)*dt))
        v2m.add(this.sprite.position,this.sprite.position,v2(0.3*dt,0.3*dt)) // Vento
        if(v2.distance(this.position,(this.manager.scene as GameScene).camera.position)>=v2.len((this.manager.scene as GameScene).camera.size)+50){
            this.destroyed=true
        }
        if(this.lifetime<0){
            this.lifetime-=dt
            if(this.config.tint){
                this.sprite.tint.a=Numeric.lerp(this.sprite.tint.a,this.config.tint.start,Numeric.dt_expo_inter(this.config.tint.time,dt))
                if(Math.abs(this.sprite.tint.a-this.config.tint.start)<=0.01)this.destroyed=true
            }
        }else{
            this.lifetime-=dt
            if(this.config.tint){
                this.sprite.tint.a=Numeric.lerp(this.sprite.tint.a,this.config.tint.end,Numeric.dt_expo_inter(this.config.tint.time,dt))
            }
        }
    }
    override on_create(): void {
        super.on_create()
        this.sprite.set_frame(this.config.frame,(this.manager.scene.app as unknown as Application).resources)
        ;(this.manager.scene as GameScene).camera.add_object(this.sprite)

        if(this.config.scale)v2m.single(this.sprite.scale,random.random1(this.config.scale.value))
        if(this.config.tint)this.sprite.tint.a=this.config.tint.start
    }
    override on_destroy(): void {
        this.sprite.destroy()
    }
}
export type CC_Rain=GameGELO&{
    rain:number
    thunder_storm:number
    active:boolean
    sound:string
    thunder_timer:number

    rain_emitter:ParticlesEmitter2D<ClientParticle2D>
    fog_emitter:ParticlesEmitter2D<ClientParticle2D>
    ambience:SoundController

    ambient:CC_Ambient

    ambience_sound:(thunder_storm:number)=>string
}

export const cc_rain:GELComponent<CC_Rain>={
    id_string:"cc_rain",
    events:{
        [gel_events.bind](){
            this.instance_type=gelo_instance_type.rain
            this.rain=0
            this.thunder_storm=0
            this.active=false
            this.sound=""
            this.thunder_timer=0
        },
        [gel_events.registry](){
            this.rain_emitter=this.scene.particles.add_emiter({
                delay:0,
                limit:100,
                enabled:false,
                particle:()=>{
                    const half_cam=v2.scale(this.scene.camera.size,0.6)
                    const position=v2.random2(v2.sub(this.scene.camera.position,half_cam),v2.add(this.scene.camera.position,half_cam))
                    const rotation=v2.lookTo(position,this.scene.camera.position)
                    const lifetime=random.float(0.2,0.5)
                    const scale=0.8
                    const perspective=2
                    return new RainParticle2D({
                        frame:{
                            main:{image:"raindrop_1",layer:this.scene.camera.layer,scale,zIndex:zIndexes.Rain1,hotspot:v2(1,0.5)},
                            wave:{image:"raindrop_2",zIndex:zIndexes.Rain2,hotspot:v2.half_one},
                        },
                        scale:{
                            main:scale
                        },
                        position,
                        rotation,
                        lifetime,
                        decay_time:10,
                        perspective_add:perspective,
                        perspective_min:perspective+1,
                        on_tick(o,_dt,timer){
                            o.sprite.rotation=v2.lookTo(position,o.manager.camera.position)
                            if(o.stage===0)o.sprite.scale.x=Numeric.clamp(v2.distance(o.sprite.position,o.manager.camera.position)*0.4-timer*0.7,scale*0.1,scale)
                        }
                    })
                },
            })
            this.fog_emitter=this.scene.particles.add_emiter({
                delay:0,
                limit:6,
                enabled:true,
                particle:()=>{
                    const half_cam=v2(this.scene.camera.size.x+10,this.scene.camera.size.y+10)
                    const position=v2.random2(v2.sub(this.scene.camera.position,half_cam),v2.add(this.scene.camera.position,half_cam))
                    return new FogParticle2D({
                        frame:{
                            image:"smoke_particle",
                            alpha:random.float(20,30),
                            hotspot:v2.half_one,
                            layer:Layers.Normal,
                            zIndex:zIndexes.Rain1,
                            scale:20,
                            tint:0xaaaacc,
                            position
                        },
                        scale:{
                            time:0.4,
                            value:{min:10,max:20}
                        },
                        tint:{
                            start:0,
                            end:20,
                            time:2
                        },
                        direction_speed:random.neg_float(0.05,0.2),
                        rotation_add:random.neg_float(0.5,1)
                    })
                },
            })
            this.ambience=this.app.sounds.create_controller("ambient",`gelo_${this.id}`)
        },
        [gel_events.unregistry](){
            this.rain_emitter.destroyed=true
            this.fog_emitter.destroyed=true
            this.ambience.destroyed=true
        },
        [gel_events.net_decode](stream:Stream){
            this.rain=stream.read_float(0,1,2)
            this.thunder_storm=stream.read_float(0,1,2)
        },
        [gel_events.tick](dt:number){
            this.active=this.rain>0&&this.scene.camera.layer>=Layers.Normal
            this.rain_emitter.enabled=this.active
            this.fog_emitter.enabled=this.active
            if(this.active){
                const len=v2.len(this.scene.camera.size)
                this.rain_emitter.limit=this.rain*11*len
                this.fog_emitter.limit=ease.sexticIn(this.rain)*1.5*len

                const sound=this.active?this.ambience_sound(this.thunder_storm):""
                if(sound!==this.sound){
                    this.sound=sound
                    this.ambience.set(sound?this.app.resources.get_sound(sound):null,{loop:true})
                }
                this.thunder_timer+=dt
                if(this.thunder_timer>=1){
                    this.thunder_timer=0
                    if(this.active&&this.thunder_storm>0&&Math.random()<=this.thunder_storm*0.5){
                        this.app.sounds.play(this.app.resources.get_sound(`thunder_${random.int(1,3)}`),{bus:"ambient",reverbs:this.scene.get_reverb(Layers.Normal)})
                    }
                }
            }
        },
    },
    methods:{
        ambience_sound(thunder_storm:number){
            return thunder_storm>0?"storm_ambience":"rain_ambience"
        },
        update_state(){
        },
    },
}

const snow_color1=ColorM.number(0xededff)
snow_color1.a=0
const snow_color2=ColorM.number(0xededff)
export const cc_snow_rain:GELComponent<CC_Rain>={
    id_string:"cc_snow_rain",
    events:{
        [gel_events.bind](){
            this.instance_type=gelo_instance_type.snow_rain
        },
    },
    methods:{
        ambience_sound(){
            return "snowstorm_ambience"
        },
        make_emitter(){
            const camera=this.scene.camera
            return this.scene.particles.add_emiter({
                delay:0.05,
                enabled:false,
                particle:()=>{
                    const ang=random.rad()
                    const dir=random.rad()
                    return new ABParticle2D({
                        frame:{
                            image:"snow_particle",
                            layer:camera.layer,
                        },
                        zIndex:zIndexes.Particles,
                        life_time:random.float(5,10),
                        direction:dir,
                        position:v2.random2(v2.sub(camera.position,camera.size),v2.add(camera.position,camera.size)),
                        speed:random.float(0.1,0.7),
                        angle:ang,
                        scale:random.float(0.4,0.7),
                        tint:snow_color1,
                        to:{
                            angle:ang+random.float(-6,6),
                            direction:dir+random.float(-3,3),
                            scale:0.01,
                            tint:snow_color2,
                        }
                    })
                },
            })
        },
    },
    extensions:[cc_rain],
}
