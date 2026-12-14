import { HideElement, ShowElement, Sound } from "common/engine/web.ts";
import { BaseGEL, Scene } from "common/engine/core.ts";
import { type Application } from "../../main/app.ts";
import { CPopup, CTabs } from "./components.ts";
import { sources } from "../../main/config.ts";
import { MenuLoadoutScene, MenuMainScene, MenuSceneManager, MenuSubScene } from "./subscenes.ts";
import { MenuPlayScene } from "./play.ts";

export class MenuScene extends Scene{
    declare app:Application
    element:HTMLDivElement=document.querySelector("#menu") as HTMLDivElement

    gel:BaseGEL

    popup!:CPopup

    sub:MenuSceneManager=new MenuSceneManager(this)
    main_scene=new MenuMainScene()
    loadout_scene=new MenuLoadoutScene()
    scenes:Record<string,MenuSubScene>

    sounds:{
        click?:Sound

        card_slidein?:Sound
        card_slideout?:Sound
        card_open_1?:Sound
        card_open_2?:Sound
        card_close_1?:Sound
        card_close_2?:Sound
    }={}

    constructor(){
        super()
        this.gel=new BaseGEL()
        this.gel.__owner=this

        this.scenes={
            main:this.main_scene,
            loadout:this.loadout_scene,
            play:new MenuPlayScene()
        }
    }

    override update(dt: number): void {
        if(this.sub.scene){
            this.sub.scene.update(dt)
        }
    }

    override async on_init(){
        super.on_init()

        await this.app.resources.load_sound("menu_music",{src:sources.menu_music},this.app.loading_scene.set_current)

        this.sounds={
            click:this.app.resources.get_sound("ui_button_click"),

            card_slidein:this.app.resources.get_sound("ui_card_slidein"),
            card_slideout:this.app.resources.get_sound("ui_card_slideout"),
            card_open_1:this.app.resources.get_sound("ui_card_open_1"),
            card_open_2:this.app.resources.get_sound("ui_card_open_2"),
            card_close_1:this.app.resources.get_sound("ui_card_close_1"),
            card_close_2:this.app.resources.get_sound("ui_card_close_2"),
        }

        this.popup=new CPopup()
        this.gel.add_component(this.popup)

        await this.app.update_api()

        await this.main_scene.init(this.sub)
        await this.loadout_scene.init(this.sub)
        await this.scenes.play.init(this.sub)
        this.sub.scene=this.main_scene
    }
    add_subscene_button(tabs:CTabs,name:string,scene:MenuLoadoutScene){
        const button=document.createElement("button")
        button.className="btn-blue menu-options-btn"
        button.textContent=name
        button.onclick=()=>this.sub.scene=scene
        tabs.options_element.appendChild(button)
    }
    override on_set(){
        ShowElement(this.element)
        //this.sub.scene=this.main_scene
        this.sub.scene?.on_after_set?.()
        const c=this.app.sounds.controllers["music"]
        c?.set?.(this.app.resources.get_sound("menu_music"),{loop:true})
    }
    override on_unset(){
        this.sub.stop_transition()
        //this.sub.scene=this.main_scene
        HideElement(this.element)
        const c=this.app.sounds.controllers["music"]
        c?.set?.()
    }
}