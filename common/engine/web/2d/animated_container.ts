import { AKeyFrame, FrameTransform } from "../../core/definition/definitions.ts"
import { AnimatedSprite2D, Sprite2D } from "./sprite.ts"
import { ClientApplication } from "../misc/app.ts"
import { ResourcesManager } from "../resources/resources.ts"
import { Container2D } from "./container.ts";
import { Container2DObject } from "./base.ts";
import { ease, EaseFunction, type Tween } from "../../core/math/utils.ts";
export type AnimationInstance = {
    loop: boolean
    enabled: boolean
    current_kf: number
    current_delay: number
    keyframes: AKeyFrame[]
    tweens: Tween<any>[]
    playing: boolean
    destroyed: boolean
    on_complete?: () => void
}
export type AnimatedContainerModeCallback=(parent?:any,...args:any)=>void
export class AnimatedContainer2D extends Container2D{
    objects=new Map<string,Container2DObject>()
    override _has_update: boolean=true

    current_animations:AnimationInstance[]=[]
    app:ClientApplication

    modes:Record<string,AnimatedContainerModeCallback>={}
    animation_parent?:any

    constructor(app:ClientApplication){
        super()
        this.app=app
    }
    stop_all_animations(){
        for(const a of this.current_animations){
            a.destroyed=true
            for(const t of a.tweens){
                t.kill()
            }
        }
        this.current_animations.length=0
    }
    play_animation(anim:AKeyFrame[],on_complete?:()=>void,loop:boolean=false,parent?:any):AnimationInstance{
        const a:AnimationInstance={
            current_kf:-1,
            current_delay:0,
            keyframes:anim,
            on_complete:on_complete,
            tweens:[],
            loop,
            enabled:true,
            playing:true,
            destroyed:false,
        }
        this.current_animations.push(a)
        return a
    }
    callmode(name:string,...args:any){
        this.modes[name]?.(this.animation_parent,...args)
    }
    override update(dt: number, resources: ResourcesManager): void {
        super.update(dt,resources)

        for(let i=0;i<this.current_animations.length;i++){
            const a=this.current_animations[i]
            if(!a.enabled || !a.playing) continue
            a.current_delay-=dt
            if(a.current_delay>0) continue
            a.current_kf++
            if(a.current_kf>=a.keyframes.length){
                if(a.loop){
                    a.current_kf = -1
                    a.current_delay = 0
                    continue
                }else{
                    a.playing=false
                    if(a.on_complete) a.on_complete()
                    this.current_animations.splice(i,1)
                    i--
                    continue
                }
            }
            const kf = a.keyframes[a.current_kf]
            a.current_delay = kf.time
            a.tweens.length=0
            for(const action of kf.actions){
                if(!action)continue
                switch(action.type){
                    case "sprite":{
                        const spr=this.get_object(action.fuser)
                        if(spr instanceof Sprite2D){
                            spr.set_frame(action,this.app.resources)
                        }else{
                            spr.transform_frame(action)
                        }
                        break
                    }
                    case "transform":{
                        const spr=this.get_object(action.fuser)
                        spr.transform_frame(action)
                        break
                    }
                    case "tween":{
                        const fuser=this.get_object(action.fuser)
                        if(kf.time>0){
                            const ease_func:EaseFunction|undefined=typeof action.ease==="string"?(ease as Record<string,EaseFunction>)[action.ease]:action.ease
                            if(action.to.position){
                                a.tweens.push(this.app.clock.add_tween({
                                    duration:kf.time,
                                    target:fuser.position,
                                    yoyo:action.yoyo,
                                    ease:ease_func,
                                    to:action.to.position
                                }))
                            }
                            if(action.to.hotspot&&fuser instanceof Sprite2D){
                                a.tweens.push(this.app.clock.add_tween({
                                    duration:kf.time,
                                    target:fuser.hotspot,
                                    yoyo:action.yoyo,
                                    ease:ease_func,
                                    to:action.to.hotspot
                                }))
                            }
                            if(action.to.rotation!==undefined){
                                a.tweens.push(this.app.clock.add_tween({
                                    duration:kf.time,
                                    target:fuser,
                                    yoyo:action.yoyo,
                                    ease:ease_func,
                                    to:{rotation:action.to.rotation}
                                }))
                            }
                            if(action.to.scale!==undefined){
                                a.tweens.push(this.app.clock.add_tween({
                                    duration:kf.time,
                                    target:fuser.scale,
                                    yoyo:action.yoyo,
                                    ease:ease_func,
                                    to:{x:action.to.scale,y:action.to.scale}
                                }))
                            }
                        }else{
                            fuser.transform_frame(action.to)
                        }
                        break
                    }
                    case "callmode":{
                        this.modes[action.mode]?.(this.animation_parent,...(action.args??[]))
                        break
                    }
                }
            }
        }
    }
    add_animated_sprite(id:string,def?:FrameTransform):AnimatedSprite2D{
        const spr=new AnimatedSprite2D()
        this.objects.set(id,spr)
        if(def)spr.transform_frame(def)
        this.add_child(spr)
        return spr
    }
    add_sprite(id:string,def?:FrameTransform):Sprite2D{
        const spr=new Sprite2D()
        this.objects.set(id,spr)
        if(def)spr.transform_frame(def)
        this.add_child(spr)
        return spr
    }
    override add_container(id:string=""):Container2D{
        const ret=super.add_container()
        this.objects.set(id,ret)
        return ret
    }
    registry(obj:Container2DObject,id:string,transform?:FrameTransform){
        this.objects.set(id,obj)
        if(transform)obj.transform_frame(transform)
        return obj
    }
    get_object(id:string):Container2DObject{
        return this.objects.get(id)!
    }
}