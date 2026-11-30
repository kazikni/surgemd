import { ColorM, gel_events, GELComponent, matrix4, ParticlesEmitter2D, random, Stream, v2 } from "common/engine/core.ts";
import { ABParticle2D, ClientParticle2D, RainParticle2D, SoundController } from "common/engine/web.ts";
import { gelo_instance_type, Layers, zIndexes } from "common/scripts/others/constants.ts";
import { GameGELO } from "../../main/gel.ts";

export type CC_Rain=GameGELO&{
    rain:number
    thunder_storm:number
    active:boolean
    sound:string
    thunder_timer:number

    emitter:ParticlesEmitter2D<ClientParticle2D>
    ambience:SoundController

    ambience_sound:(thunder_storm:number)=>string
    make_emitter():ParticlesEmitter2D<ClientParticle2D>
    update_state():void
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
            this.emitter=this.make_emitter()
            this.ambience=this.app.sounds.create_controller("ambient",`gelo_${this.id}`)
        },
        [gel_events.unregistry](){
            this.emitter.destroyed=true
            this.ambience.destroyed=true
        },
        [gel_events.net_decode](stream:Stream){
            this.rain=stream.read_float(0,1,1)
            this.thunder_storm=stream.read_float(0,1,1)
            this.update_state()
        },
        [gel_events.tick](dt:number){
            const camera=this.scene.camera
            this.update_state()
            this.emitter.limit=this.rain>0?20+(this.rain*200)/camera.zoom:0

            this.thunder_timer+=dt
            if(this.thunder_timer<1)return
            this.thunder_timer=0
            if(this.active&&this.thunder_storm>0&&Math.random()<=this.thunder_storm*0.5){
                this.app.sounds.play(this.app.resources.get_sound(`thunder_${random.int(1,3)}`),{bus:"ambient"})
            }
        },
    },
    methods:{
        ambience_sound(thunder_storm:number){
            return thunder_storm>0?"storm_ambience":"rain_ambience"
        },
        update_state(){
            this.active=this.rain>0&&this.scene.camera.layer>=Layers.Normal
            this.emitter.enabled=this.active
            const sound=this.active?this.ambience_sound(this.thunder_storm):""
            if(sound===this.sound)return
            this.sound=sound
            this.ambience.set(sound?this.app.resources.get_sound(sound):null,{loop:true})
        },
        make_emitter(){
            const camera=this.scene.camera
            return this.scene.particles.add_emiter({
                delay:0,
                limit:100,
                enabled:false,
                particle:()=>{
                    const speed=random.float(25,30)
                    const radius=Math.max(camera.width,camera.height)*random.float(0.9,1.1)
                    const spawn=v2.add(camera.position,v2.from_RadAngle(random.rad(),radius))
                    const dir_vec=v2.sub(camera.position,spawn)
                    const lifetime=v2.len(dir_vec)*random.float(0.13,0.95)/speed
                    return new RainParticle2D({
                        frame:{
                            main:{image:"raindrop_1",layer:camera.layer,scale:random.float(0.4,0.7)},
                            wave:{image:"raindrop_2"},
                        },
                        zindex:{
                            main:zIndexes.Rain1,
                            wave:zIndexes.Rain2,
                        },
                        position:spawn,
                        rotation:Math.atan2(dir_vec.y,dir_vec.x),
                        speed,
                        lifetime,
                        decay_time:10,
                        on_tick:(o:RainParticle2D)=>{
                            if(o.stage===0){
                                if(!o.sprite.matrix)o.sprite.matrix=matrix4.identity()
                                matrix4.m.topdown_perspective_2d(o.sprite.matrix,camera.position,4-(3*(o.ticks/o.lifetime)),0)
                            }else{
                                o.sprite.matrix=undefined
                            }
                        }
                    })
                },
            })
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
