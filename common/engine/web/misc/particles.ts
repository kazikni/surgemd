import { FrameDef } from "../../core/definition/definitions.ts"
import { Particle2D, ParticlesManager2D } from "../../core/app/particles.ts"
import { v2, v2m, Vec2 } from "../../core/math/vec2.ts"
import { Color, ColorM } from "../../core/math/color.ts"
import { Sprite2D } from "../2d/sprite.ts"
import { EaseFunction, Numeric } from "../../core/math/utils.ts"
import { type ClientScene2D, type ClientApplication } from "./app.ts";
import { matrix4 } from "../../core.ts";
import { type Camera2D } from "../2d/camera.ts";

export class ClientParticlesManager2D<Particle extends ClientParticle2D> extends ParticlesManager2D<Particle>{
    camera!:Camera2D
}
export abstract class ClientParticle2D extends Particle2D{
    declare manager:ClientParticlesManager2D<any>
    constructor(){
        super()
    }
    override on_create(): void {
    }
    override on_destroy(): void {
    }
}
export interface ABParticle2Config{
    frame:FrameDef
    position:Vec2
    speed:number
    direction:number
    life_time:number
    velocity?:Vec2
    zIndex?:number
    layer?:number
    angle?:number
    scale?:number
    tint?:Color
    to?:{
        position?:Vec2
        speed?:number
        direction?:number
        angle?:number
        scale?:number
        tint?:Color
        tint_ease?:EaseFunction
        velocity?:Vec2
    }
    on_tick?:(obj:ABParticle2D,dt:number)=>void
}
export interface RainParticle2Config{
    frame:{
        main:FrameDef
        wave:FrameDef
    }
    scale?:{
        main:number
    }
    lifetime?:number
    zindex?:{
        main:number
        wave:number
    }
    position:Vec2
    rotation:number
    decay_time?:number
    perspective_min?:number
    perspective_add?:number
    on_tick?:(obj:RainParticle2D,dt:number)=>void
}
export class ABParticle2D extends ClientParticle2D{
    ticks=0
    config:ABParticle2Config
    sprite:Sprite2D=new Sprite2D()

    constructor(config:ABParticle2Config){
        super()
        this.config=config
        this.sprite.position=config.position
        this.position=this.sprite._position
        
        this.sprite.scale=v2(config.scale??1,config.scale??1)
        this.sprite.rotation=config.angle??0
        this.sprite.zIndex=config.zIndex??0
        if(config.layer)this.sprite.layer=config.layer
        if(config.tint)this.sprite.tint=ColorM.clone(config.tint)
    }
    override update(dt: number): void {
        this.ticks+=dt
        if(this.ticks>=this.config.life_time){
            this.destroyed=true
        }

        const tt=this.ticks/this.config.life_time
        let speed=this.config.speed
        if(this.config.to?.speed){
            speed=Numeric.lerp(this.config.speed,this.config.to.speed,tt)
        }
        if(this.config.to?.angle){
            this.sprite._rotation=Numeric.lerp(this.config.angle??0,this.config.to.angle,tt)
        }
        let dire=this.config.direction
        if(this.config.to?.direction){
            dire=Numeric.lerp(this.config.direction,this.config.to.direction,tt)
        }
        if(this.config.to?.scale){
            this.scale=Numeric.lerp(this.config.scale??1,this.config.to.scale,tt)
            this.sprite._scale._x=this.scale
            this.sprite._scale._y=this.scale
        }
        if(this.config.to?.tint){
            this.sprite.tint=ColorM.lerp(this.config.tint??ColorM.default.white,this.config.to.tint,this.config.to.tint_ease===undefined?tt:this.config.to.tint_ease(tt))
        }
        let velocity=this.config.velocity
        const vel=v2.from_RadAngle(dire,speed)
        if(velocity){
            if(this.config.to?.velocity)velocity=v2.lerp(velocity,this.config.to.velocity,tt)
            v2m.add(vel,vel,velocity)
        }
        v2m.scale(vel,vel,dt)
        
        this.sprite._position._x+=vel.x
        this.sprite.position.y+=vel.y
        this.config.on_tick?.(this,dt)

    }
    override on_create(): void {
        super.on_create()
        this.sprite.set_frame(this.config.frame,(this.manager.scene.app as unknown as ClientApplication).resources);
        (this.manager.scene as ClientScene2D).camera.add_object(this.sprite)
    }
    override on_destroy(): void {
        this.sprite.destroy()
    }
}
export class RainParticle2D extends ClientParticle2D{
    ticks=0
    stage=0

    config:RainParticle2Config
    sprite:Sprite2D=new Sprite2D()
    lifetime:number

    constructor(config:RainParticle2Config){
        super()
        this.config=config
        this.sprite.position=config.position
        this.position=this.sprite._position
        this.sprite.scale.x=0
        this.sprite.rotation=config.rotation
        this.sprite.hotspot=v2(1,.5)
        //this.vel=v2.from_RadAngle(config.rotation,config.speed??12)
        if(config.zindex){
            this.sprite.zIndex=config.zindex.main
        }
        this.lifetime=config.lifetime??1
        this.sprite.tint={r:255,b:255,g:255,a:0}
    }
    override update(dt: number): void {
        switch(this.stage){
            case 0:{
                if(this.ticks>=this.lifetime){
                    this.ticks=0
                    this.stage=1
                }
                if(!this.sprite.matrix)this.sprite.matrix=matrix4.identity()
                matrix4.m.topdown_perspective_2d(this.sprite.matrix,this.manager.camera.position,(this.config.perspective_min??5)-((this.config.perspective_add??4)*(this.ticks/this.lifetime)),0)
                this.ticks+=dt
                this.sprite.tint.a=Numeric.clamp((this.ticks/(this.lifetime*0.2))*255,0,255)
                //this.sprite.scale.x=Numeric.clamp((this.ticks/(this.lifetime*0.2))*(this.config.scale?.main??1),0,this.config.scale?.main??1)
                break
            }
            case 1:{
                this.sprite.scale.x-=dt*(this.config.decay_time??3)
                this.sprite.tint.a=255
                if(!this.sprite.matrix)this.sprite.matrix=matrix4.identity()
                matrix4.m.topdown_perspective_2d(this.sprite.matrix,this.manager.camera.position,(this.config.perspective_min??5)-(this.config.perspective_add??4),0)
                if(this.sprite.scale.x<=0){
                    this.ticks=0
                    this.stage=2
                    this.sprite.set_frame(this.config.frame.wave,(this.manager.scene.app as unknown as ClientApplication).resources)
                    v2m.single(this.sprite.scale,0.1)
                    this.sprite.hotspot=v2.half_one
                    if(this.config.zindex){
                        this.sprite.zIndex=this.config.zindex.wave
                    }
                }
                break
            }
            case 2:{
                this.sprite.matrix=undefined
                if(this.ticks>=1){
                    this.destroyed=true
                }
                this.ticks+=2*dt
                this.sprite.tint.a=(1-this.ticks)*255
                this.sprite.scale=v2.add(this.sprite.scale,v2(6*dt,6*dt))
                break
            }
        }
        this.config.on_tick?.(this,dt)
    }
    override on_create(): void {
        super.on_create()
        this.sprite.set_frame(this.config.frame.main,(this.manager.scene.app as unknown as ClientApplication).resources);
        (this.manager.scene as ClientScene2D).camera.add_object(this.sprite)
        this.sprite.visible=true
    }
    override on_destroy(): void {
        this.sprite.destroy()
    }
}