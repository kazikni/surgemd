import { v2 } from "common/engine/core.ts";
import { Sprite2D } from "common/engine/web.ts";
import { zIndexes } from "common/scripts/others/constants.ts";
import { type PingData, type PingDef } from "common/scripts/definitions/loadout/pings.ts";
import { GameObject, type GameScene } from "../gel.ts";

export class Ping extends GameObject{
    sprite?:Sprite2D
    def!:PingDef
    ping_id:number=0
    color:number=0
    time:number=0
    pulse:number=0

    constructor(){
        super()
        this.allow_tick=true
    }

    static spawn(scene:GameScene,layer:number,data:PingData):Ping|undefined{
        const def=scene.app.definitions.pings.getFromNumberSafe(data.def)
        if(!def)return
        scene.pings.get(data.id)?.destroy()
        const ping=new Ping()
        ping.def=def
        ping.ping_id=data.id
        ping.color=data.color
        scene.add_object(ping,layer)
        ping.position=v2.clone(data.position)
        if(def.world_version){
            ping.sprite=new Sprite2D()
            ping.sprite.set_frame({
                image:`${def.id_string}_world`,
                tint:data.color,
                scale:1.6,
                hotspot:v2.half_one,
                position:ping.position,
                zIndex:zIndexes.PingWorld,
                layer,
            },scene.app.resources)
            scene.camera.add_object(ping.sprite)
        }
        scene.pings.set(data.id,ping)
        scene.app.sounds.play(scene.app.resources.get_sound(`${def.id_string}_audio`))
        return ping
    }

    on_layer_set(){
        if(this.sprite)this.sprite.layer=this.layer
    }
    on_destroy(){
        this.sprite?.destroy()
        if(this.scene.pings.get(this.ping_id)===this)this.scene.pings.delete(this.ping_id)
    }
    on_tick(dt:number){
        if(this.pulse<100)this.pulse=Math.min(this.pulse+dt*15,100)
        if(this.def.lifetime===undefined)return
        this.time+=dt
        if(this.time>=this.def.lifetime)this.destroy()
    }
}
