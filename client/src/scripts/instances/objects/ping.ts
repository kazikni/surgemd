import { v2 } from "common/engine/core.ts";
import { Sprite2D } from "common/engine/web.ts";
import { Layers, zIndexes } from "common/scripts/others/constants.ts";
import { GameObject, type GameScene } from "../gel.ts";
import { type PingInstance } from "../gelo/map_info.ts";

export class PingObject extends GameObject{
    sprite?:Sprite2D
    instance!:PingInstance

    constructor(){
        super()
    }

    static spawn(scene:GameScene,instance:PingInstance):PingObject|undefined{
        const ping=new PingObject()
        ping.instance=instance
        scene.add_object(ping,Layers.Normal)
        ping.position=instance.position
        if(instance.def.world_version){
            ping.sprite=new Sprite2D()
            ping.sprite.set_frame({
                image:`${instance.def.id_string}_world`,
                tint:instance.color,
                scale:1.6,
                hotspot:v2.half_one,
                position:ping.position,
                zIndex:zIndexes.PingWorld,
                layer:999,
            },scene.app.resources)
            ping.sprite.propertys={"all_layers":true}
            scene.camera.add_object(ping.sprite)
        }
        return ping
    }

    on_layer_set(){
        if(this.sprite)this.sprite.layer=this.layer
    }
    on_destroy(){
        this.sprite?.destroy()
    }
}