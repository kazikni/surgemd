import { Angle, CircleCollider2D, ease, Stream, v2, v2m } from "common/engine/core.ts";
import { Container2D, Sprite2D } from "common/engine/web.ts";
import { type GunDef } from "common/scripts/definitions/items/guns.ts";
import { type HelmetDef } from "common/scripts/definitions/items/equipaments.ts";
import { type MeleeDef } from "common/scripts/definitions/items/melees.ts";
import { GameItemType, ItemQualitySettings } from "common/scripts/definitions/utils.ts";
import { decode_loot_data } from "common/scripts/others/functions.ts";
import { GameConstants, type LootData, object_instance_type, ObjectType, zIndexes } from "common/scripts/others/constants.ts";
import { GameObject } from "../gel.ts";
import { Debug_Colliders } from "../../main/config.ts";
import { c_draw_collider } from "../components/draw.ts";
import { type Human } from "./human/human.ts";

export class Loot extends GameObject{
    loot_data!:LootData
    container:Container2D=new Container2D()
    sprite_main:Sprite2D=new Sprite2D()
    sprite_outline:Sprite2D=new Sprite2D()

    constructor(){
        super()
        this.object_type=ObjectType.Loot
        this.instance_type=object_instance_type.loot
        this.allow_tick=true
        this.container.visible=false
        this.container.zIndex=zIndexes.Loots
        this.sprite_main.hotspot=v2.half_one
        this.sprite_main.visible=false
        this.sprite_main.zIndex=3
        this.sprite_outline.hotspot=v2.half_one
        this.sprite_outline.visible=false
        this.sprite_outline.zIndex=0
        this.container.add_child(this.sprite_main)

        if(Debug_Colliders){
            this.add_component(c_draw_collider)
        }
    }

    on_create(){
        this.scene.camera.add_object(this.container)
    }
    on_destroy(){
        this.container.destroy()
    }
    on_layer_set(){
        this.container.layer=this.layer
    }
    on_tick(){
        if(this.scene.global_interpolation!==undefined)v2m.lerp(this.container.position,this.position,this.scene.global_interpolation)
    }
    on_decode_net(stream:Stream,full:boolean){
        this.position=stream.read_pos2()
        if(full){
            this.set_loot_data(decode_loot_data(this.app.definitions,stream))
            this.container.position=this.position
        }else if(this.scene.global_interpolation===undefined){
            this.container.position=this.position
        }
    }

    override can_interact(user:Human):boolean{
        return !this.destroyed&&this.loot_data!==undefined&&this.loot_data.count>0&&user.collider.colliding_with(this.collider)
    }
    override interaction_message():string{
        if(!this.loot_data)return ""
        const item=this.loot_data.item
        return this.app.translation.get("interact.loot",{
            source:this.app.translation.get(item.tname??`items.${item.id_string}`,{},item.name??item.id_string),
            count:this.loot_data.count>1?` (${this.loot_data.count})`:"",
        })
    }
    set_loot_data(data:LootData){
        this.loot_data=data
        this.base_collider=new CircleCollider2D(v2(0,0),GameConstants.loot.main_radius[data.item.item_type!]??0.5)
        switch(data.item.item_type!){
            case GameItemType.gun:
                this.sprite_main.frame=this.app.resources.get_frame((data.item as GunDef).assets?.item??data.item.id_string)
                this.sprite_main.rotation=Angle.deg2rad(-30)
                this.sprite_main.visible=true
                this.sprite_main.scale=v2(2,2)
                if(this.app.save.settings.get_var("game_ammo_outline")){
                    this.sprite_outline.frame=this.app.resources.get_frame(`${(data.item as unknown as GunDef).ammo_type}_outline`)
                }else{
                    this.sprite_outline.frame=this.app.resources.get_frame("rarity_outline")
                    this.sprite_outline.transform_frame({
                        tint:ItemQualitySettings[data.item.rank].tint
                    })
                }
                this.sprite_outline.visible=true;
                this.sprite_outline.scale=v2(2,2);

                this.container.add_child(this.sprite_outline)
                break
            case GameItemType.ammo:
                this.sprite_main.frame=this.app.resources.get_frame(data.item.id_string)
                this.sprite_main.visible=true;
                this.sprite_main.scale=v2(1.2,1.2)
                this.sprite_outline.visible=false;
                break
            case GameItemType.consumible:
                this.sprite_main.frame=this.app.resources.get_frame(data.item.id_string)
                this.sprite_main.visible=true
                this.sprite_outline.frame=this.app.resources.get_frame(`null_outline`)
                this.sprite_outline.visible=true;
                this.sprite_main.scale=v2(1.5,1.5)
                this.sprite_outline.scale=v2(1.4,1.4);
                this.container.add_child(this.sprite_outline)
                break
            case GameItemType.helmet:
                this.sprite_main.frame=this.app.resources.get_frame(data.skin!==undefined&&(data.item as HelmetDef).skins?.[data.skin]?(data.item as HelmetDef).skins![data.skin]:data.item.id_string)
                this.sprite_main.visible=true
                this.sprite_outline.frame=this.app.resources.get_frame(`null_outline`)
                this.sprite_outline.visible=true
                this.sprite_main.scale=v2(0.8,0.8)
                this.sprite_outline.scale=v2(1.4,1.4)
                this.container.add_child(this.sprite_outline)
                break
            case GameItemType.vest:
                this.sprite_main.frame=this.app.resources.get_frame(data.item.id_string)
                this.sprite_main.visible=true
                this.sprite_outline.frame=this.app.resources.get_frame(`null_outline`)
                this.sprite_outline.visible=true;
                this.sprite_main.scale=v2(1,1);
                this.sprite_outline.scale=v2(1.4,1.4);
                this.container.add_child(this.sprite_outline)
                break
            case GameItemType.backpack:
                this.sprite_main.frame=this.app.resources.get_frame(data.item.id_string)
                this.sprite_main.visible=true
                this.sprite_outline.frame=this.app.resources.get_frame(`null_outline`)
                this.sprite_outline.visible=true;
                this.sprite_main.scale=v2(1,1);
                this.sprite_outline.scale=v2(1.4,1.4);
                this.container.add_child(this.sprite_outline)
                break
            case GameItemType.scope:
                this.sprite_main.frame=this.app.resources.get_frame(data.item.id_string)
                this.sprite_main.visible=true
                this.sprite_outline.frame=this.app.resources.get_frame(`null_outline`)
                this.sprite_outline.visible=true;
                this.sprite_main.scale=v2(2,2);
                this.sprite_outline.scale=v2(1.4,1.4);
                this.container.add_child(this.sprite_outline)
                break
            case GameItemType.grenade:
                this.sprite_main.frame=this.app.resources.get_frame(data.item.id_string)
                this.sprite_main.visible=true
                this.sprite_main.scale=v2(2,2)
                this.sprite_outline.frame=this.app.resources.get_frame(`null_outline`)
                this.sprite_outline.visible=true
                this.sprite_outline.scale=v2(1.4,1.4);
                this.sprite_main.rotation=Angle.deg2rad(-30)
                this.container.add_child(this.sprite_outline)
                break
            case GameItemType.melee:
                this.sprite_main.frame=this.app.resources.get_frame(((data.item as MeleeDef).assets?.item??this.loot_data.item.id_string))
                this.sprite_main.rotation=Angle.deg2rad(-30)
                this.sprite_main.visible=true
                this.sprite_main.scale=v2(2,2)
                this.sprite_outline.frame=this.app.resources.get_frame(`null_outline`)
                this.sprite_outline.visible=true;
                this.sprite_outline.scale=v2(1.9,1.9);
                this.container.add_child(this.sprite_outline)
                break
            case GameItemType.accessory:
                this.sprite_main.frame=this.app.resources.get_frame(this.loot_data.item.id_string)
                this.sprite_main.visible=true
                this.sprite_main.scale=v2(2,2)
                this.sprite_outline.frame=this.app.resources.get_frame(`accessory_outline`)
                this.sprite_outline.visible=true
                this.sprite_outline.scale=v2(2,2)
                this.container.add_child(this.sprite_outline)
                break
        }
        this.container.visible=true
        if(this.is_new){
            v2m.single(this.container.scale,0)
            this.app.clock.add_tween({
                duration:3,
                target:this.container.scale,
                ease:ease.elasticOut,
                to:{
                    x:1,
                    y:1
                },
            })
        }
    }
}
