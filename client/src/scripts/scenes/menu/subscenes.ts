import { polygon2, PolygonCollider2D, random, RectCollider2D, Scene, SceneManager, SeededRandom, v2 } from "common/engine/core.ts"
import { HideElement, ShowElement } from "common/engine/web.ts"
import { type MenuScene } from "./scene.ts"
import { GameGELO, GameScene } from "../../main/gel.ts";
import { cc_gamemap, CC_GameMap } from "../../gelo/map.ts";
import { FloorType } from "common/scripts/others/terrain.ts";
import { Human } from "../../objects/human/human.ts";
import { LoadoutBodyDef, LoadoutEyesDef, LoadoutFootDef, LoadoutHairDef, LoadoutLegDef, LoadoutShirtDef } from "common/scripts/definitions/loadout/skins.ts";
import { HumanAnimationType } from "common/scripts/others/constants.ts";
import { GameItemType } from "common/scripts/definitions/utils.ts";

export class MenuSceneManager extends SceneManager<MenuSubScene>{
    constructor(public menu:MenuScene){
        super()
    }
}
export class MenuSubScene extends Scene{
    declare app:MenuSceneManager
}

export class MenuMainScene extends MenuSubScene{
    declare app:MenuSceneManager
    override on_set(){
        ShowElement(this.app.menu.menu)
    }
    override on_unset(){
        HideElement(this.app.menu.menu)
    }
}

export class MenuLoadoutScene extends MenuSubScene{
    game:GameScene=new GameScene()

    human!:Human
    action_delay:number=0

    element:HTMLDivElement=document.createElement("div")

    override on_init(){
        this.element.id="menu-loadout-scene"

        const back=document.createElement("button")
        back.className="close-btn btn-red"
        back.textContent="X"
        back.style.cssText="position:absolute;left:0.5vw;top:0.5vw;width:3vw;height:3vw;"
        back.onclick=()=>this.app.menu.sub.scene=this.app.menu.main_scene
        this.element.appendChild(back)

        this.game.init(this.app.menu.app)
        this.game.map=new GameGELO() as CC_GameMap
        this.game.map.add_component(cc_gamemap)
        this.game.gelo.registry(this.game.map,"map")

        const random=new SeededRandom(0)
        this.game.map.set_map({
            terrain:[
                {hb:new RectCollider2D(v2(0,0),v2(100,100)),layer:this.game.map.default_layer,smooth:false,type:FloorType.Water,visible:true},
                {hb:new PolygonCollider2D(polygon2.jagged_rectangle(v2(46,0),v2(100,56),10,8,random)),layer:this.game.map.default_layer,smooth:false,type:FloorType.Sand,visible:true},
                {hb:new PolygonCollider2D(polygon2.jagged_rectangle(v2(50,0),v2(100,50),10,8,random)),layer:this.game.map.default_layer,smooth:false,type:FloorType.Grass,visible:true}
            ],
            size:v2(100,100)
        })

        this.game.camera.position=v2(50,50)
        this.game.camera.zoom=1.6
        this.game.camera.layer=this.game.map.default_layer

        this.human=this.game.add_object(new Human(),this.game.map.default_layer) as Human
        this.human.container.visible=true
        this.human.dead=false
        this.human.position=v2(53,50)
        this.human.container.position=v2(53,50)
        this.human.rotation=Math.PI/2
        this.human.container.rotation=Math.PI/2

        this.update_human()
    }
    update_human(){
        const defs=this.app.menu.app.definitions
        const loadout=this.app.menu.app.get_loadout()

        const hair_def=defs.loadout.getFromStringSafe(loadout.hair!) as LoadoutHairDef
        this.human.visual={
            accessorys:[],
            body:{
                def:defs.loadout.getFromStringSafe(loadout.body!) as LoadoutBodyDef,
                tint:loadout.body_tint!,
            },
            legs:defs.loadout.getFromStringSafe(loadout.legs!) as LoadoutLegDef,
            foot:defs.loadout.getFromStringSafe(loadout.foot!) as LoadoutFootDef,
            eyes:defs.loadout.getFromStringSafe(loadout.eyes!) as LoadoutEyesDef,
            shirt:defs.loadout.getFromStringSafe(loadout.shirt!) as LoadoutShirtDef,
            hair:hair_def?{
                def:hair_def,
                tint:loadout.hair_tint!,
                paint:loadout.hair_paint
            }:undefined
        }
        this.human.update_visual()

        this.human.hand=defs.game_items.valueString["fist"]
        this.human.set_hand_visual(this.human.hand)
    }
    override on_set(){
        ;(this.app.menu.menu.parentElement??document.body).appendChild(this.element)
        ShowElement(this.app.menu.app.renderer.canvas)

        this.update_human()
    }
    override on_unset(){
        this.element.remove()
        HideElement(this.app.menu.app.renderer.canvas)
    }
    override update(dt:number){
        this.game.update(dt,false,true)
        this.game.draw(dt)

        if(this.human.hand?.item_type===GameItemType.melee){
            this.action_delay-=dt
            if(this.action_delay<=0){
                this.action_delay+=random.float(0.5,4)
                this.human.play_action_animation({type:HumanAnimationType.Melee})
            }
        }
    }
}