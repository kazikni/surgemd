import { BackgroundEDef, BaseGEL, ColorM, Numeric, polygon2, PolygonCollider2D, random, RectCollider2D, Scene, SceneManager, SeededRandom, sleep, v2 } from "common/engine/core.ts"
import { HideElement, ShowElement } from "common/engine/web.ts"
import { type MenuScene } from "./scene.ts"
import { GameGELO, GameScene } from "../../main/gel.ts";
import { cc_gamemap, CC_GameMap } from "../../gelo/map.ts";
import { cc_human_name, CC_Human_Name, Human } from "../../objects/human/human.ts";
import { LoadoutBodyDef, LoadoutEyesDef, LoadoutFootDef, LoadoutHairDef, LoadoutLegDef, LoadoutShirtDef } from "common/scripts/definitions/loadout/skins.ts";
import { HumanAnimationType } from "common/scripts/others/constants.ts";
import { GameItemType } from "common/scripts/definitions/utils.ts";
import { make_loadout_menu, MenuInitDefault } from "./def.ts";
import { CBackgrounds, CFeaturedLinks, CSocialLinks, CTabs, CVersion } from "./components.ts";
import { backgrounds } from "common/scripts/config/background_effect.ts";
import { socials } from "../../main/config.ts";


export class MenuSceneManager extends SceneManager<MenuSubScene>{
    overlay?:HTMLDivElement
    transitioning:boolean=false

    transitions:Record<string,HTMLDivElement>={}
    static_transition:HTMLDivElement=document.createElement("div")
    tv_transition:HTMLDivElement=document.createElement("div")

    constructor(public menu:MenuScene){
        super()
        this.static_transition.style.cssText="width:100%;height:100%;position:absolute;z-index:99;background-color:#000"
        this.static_transition.innerHTML=`<div class="tv-static" style="opacity:0.5;filter: brightness(0.2) contrast(1.2) sepia(1) hue-rotate(180deg) saturate(3);"><div>`
    
        this.tv_transition.className="tv-vhs-noise"
        this.tv_transition.innerHTML=`<div class="vhs-noise"></div><span class="vhs-label">Transition ▶</span>`
    
        this.transitions={
            static:this.static_transition,
            tv:this.tv_transition
        }
    }
    async transition(scene:MenuSubScene,overlay:HTMLDivElement|string=this.static_transition,duration:number=3){
        if(this.transitioning||this.scene===scene)return
        if(typeof overlay==="string")overlay=this.transitions[overlay]
        this.transitioning=true
        document.body.appendChild(overlay)
        this.overlay=overlay
        const fade=(from:number,to:number,easing:string,duration:number)=>overlay.animate([{opacity:from},{opacity:to}],{duration,easing,fill:"forwards"}).finished
        try{
            await fade(0,1,"linear",duration*475)
            this.scene=scene
            await sleep(duration*0.05)
            await fade(1,0,"linear",duration*475)
        }catch{
            return
        }
        this.stop_transition()
    }
    stop_transition(){
        this.transitioning=false
        if(this.overlay){
            for(const a of this.overlay.getAnimations())a.cancel()
            this.overlay.remove()
        }
    }
}
export class MenuSubScene extends Scene{
    declare app:MenuSceneManager
}

export class MenuMainScene extends MenuSubScene{
    declare app:MenuSceneManager

    element:HTMLDivElement=document.createElement("div")

    gel!:BaseGEL

    background?:CBackgrounds
    featured_links?:CFeaturedLinks
    version?:CVersion
    social?:CSocialLinks

    constructor(){
        super()
    }
    override async on_init(): Promise<void> {
        this.gel=new BaseGEL()
        this.gel.__owner=this.app.menu

        this.background=new CBackgrounds(backgrounds.city_river,this.element)
        this.gel.add_component(this.background)

        this.featured_links=new CFeaturedLinks(this.element)
        this.featured_links.set_links([
            {
                name:"Content Creators",
                class:"btn-blue partner content-creator",
                content:[
                    random.choose([
                        {name:"Kazikni",url:"https://youtube.com/@kazikni"},
                        {name:"Namerio",url:"https://youtube.com/@namerio1"},
                    ]),
                ]
            },
            {
                name:"Partners",
                class:"btn-blue partner",
                content:[
                    {name:"Resurviv.biz",url:"https://resurviv.biz"}
                ]
            }
        ])
        this.gel.add_component(this.featured_links)

        this.version=new CVersion(this.element)
        this.gel.add_component(this.version)

        this.social=new CSocialLinks(socials,this.element)
        this.gel.add_component(this.social)

        const main=new CTabs(this.element)
        await MenuInitDefault(main,this.app.menu)
        this.gel.add_component(main)

        this.app.menu.element.appendChild(this.element)
        HideElement(this.element)
    }

    override on_set(){
        ShowElement(this.element)
    }
    override on_unset(){
        HideElement(this.element)
    }
}

export class MenuLoadoutScene extends MenuSubScene{
    game:GameScene=new GameScene()

    human!:Human&CC_Human_Name
    action_delay:number=0
    preview_item?:string

    element:HTMLDivElement=document.createElement("div")

    panel:HTMLDivElement=document.createElement("div")
    panel_tabs:Record<string,{button:HTMLButtonElement,content:HTMLDivElement}>={}
    current_tab:string=""
    preview_pending:boolean=false

    override on_init(){
        this.element.id="menu-loadout-scene"

        this.game.init(this.app.menu.app)
        this.game.map=new GameGELO() as CC_GameMap
        this.game.map.add_component(cc_gamemap)
        this.game.gelo.registry(this.game.map,"map")

        //const random=new SeededRandom(0)
        this.game.map.set_map({
            /*terrain:[
                {hb:new RectCollider2D(v2(0,0),v2(100,100)),layer:this.game.map.default_layer,smooth:false,type:FloorType.Water,visible:true},
                {hb:new PolygonCollider2D(polygon2.jagged_rectangle(v2(46,0),v2(100,56),10,8,random)),layer:this.game.map.default_layer,smooth:false,type:FloorType.Sand,visible:true},
                {hb:new PolygonCollider2D(polygon2.jagged_rectangle(v2(50,0),v2(100,50),10,8,random)),layer:this.game.map.default_layer,smooth:false,type:FloorType.Grass,visible:true}
            ],*/
            size:v2(100,100)
        })

        this.game.camera.position=v2(50,50)
        this.game.camera.layer=this.game.map.default_layer
        this.game.camera.aspect_lock=true

        this.human=this.game.add_object(new Human(),this.game.map.default_layer) as Human&CC_Human_Name
        this.human.add_component(cc_human_name)
        this.human.container.visible=true
        this.human.dead=false
        this.human.position=v2(53,50)
        this.human.container.position=v2(53,50)
        this.human.rotation=Math.PI/2
        this.human.container.rotation=Math.PI/2

        this.human.hand=this.app.menu.app.definitions.game_items.valueString["fist"]
        this.update_human()
        this.build_panel()
    }

    build_panel(){
        const menu=this.app.menu
        const translation=menu.app.translation
        const {options,subtabs}=make_loadout_menu(menu,(def)=>{
            this.human.play_action_animation({type:HumanAnimationType.Emote,id:menu.app.definitions.game_objects.keysString[def.id_string]})
        },(def)=>{
            if(def.item_type!==GameItemType.gun&&def.item_type!==GameItemType.melee&&def.item_type!==GameItemType.grenade){
                if(def.item_type===GameItemType.helmet){
                    this.human.sprites.helmet.visible=true
                    this.human.sprites.helmet.position=def.position??v2(0,0)
                    this.human.sprites.helmet.frame=def?menu.app.resources.get_frame((def.skins?.[0]?def.skins[0]:def.id_string)+"_world"):undefined
                }else{
                    this.human.sprites.helmet.visible=false
                }
                if(def.item_type===GameItemType.vest){
                    this.human.sprites.vest.visible=true
                    this.human.sprites.vest.tint=ColorM.number(def.tint)
                }else{
                    this.human.sprites.vest.visible=false
                }
                if(def.item_type===GameItemType.backpack){
                    this.human.sprites.backpack.visible=true
                    this.human.sprites.backpack.frame=def&&!def.no_world_image?menu.app.resources.get_frame(def.id_string+"_world"):undefined
                }else{
                    this.human.sprites.backpack.visible=false
                }
                this.human.play_action_animation({type:HumanAnimationType.Pickup,item:menu.app.definitions.game_items.keysString[def.id_string]})
            }else{
                this.preview_item=def.id_string
                this.human.play_action_animation({type:HumanAnimationType.Switch,item:menu.app.definitions.game_items.keysString[def.id_string]})
            }
            
        })

        this.panel.id="menu-loadout-panel"
        this.panel.className="menu-panel-blue"
        this.panel.style.cssText="user-select:none;position:fixed;left:30%;top:50%;transform:translate(-50%,-50%);width:40vw;height:40vw;display:grid;grid-template-columns:22% 1fr;grid-template-rows:auto 1fr;gap:1vw;padding:1vw;box-sizing:border-box;pointer-events:auto;z-index:10"

        const title=document.createElement("h1")
        title.className="span-text-base"
        title.textContent=translation.get("menu.options.loadout")
        title.style.cssText="grid-column:1/3;margin:0;text-align:center"

        const nav=document.createElement("div")
        nav.style.cssText="display:flex;flex-direction:column;gap:1vw"

        const content=document.createElement("div")
        content.style.cssText="overflow-y:auto;padding:1vw;"
        content.className="menu-panel-blue"

        this.panel.append(title,nav,content)
    
        const ctx={menu,c:undefined as unknown as CTabs}
        for(const id in subtabs){
            const div=document.createElement("div")
            div.style.display="none"
            subtabs[id].generate(div,ctx)
            content.appendChild(div)
            this.panel_tabs[id]={content:div,button:undefined as unknown as HTMLButtonElement}
        }
        for(const option of options){
            if(!option)continue
            if(option.type==="label"){
                const label=document.createElement("p")
                label.className="span-text-base"
                label.textContent=translation.get(option.name)
                nav.appendChild(label)
                continue
            }
            const button=document.createElement("button")
            button.className="btn-blue"
            button.style.width="100%"
            button.textContent=translation.get(option.name)
            button.onclick=(e)=>{
                if(option.subtab)this.load_panel_tab(option.subtab)
                option.onclick?.(e)
            }
            nav.appendChild(button)
            if(option.subtab&&this.panel_tabs[option.subtab])this.panel_tabs[option.subtab].button=button
        }

        const back=document.createElement("button")
        back.className="close-btn btn-red"
        back.textContent="X"
        back.onclick=()=>this.app.menu.sub.transition(this.app.menu.main_scene)
        this.panel.appendChild(back)

        const preview=()=>{
            if(this.preview_pending)return
            this.preview_pending=true
            requestAnimationFrame(()=>{
                this.preview_pending=false
                this.update_human()
            })
        }
        for(const ev of ["input","change","click"])this.panel.addEventListener(ev,preview)

        const first=Object.keys(subtabs)[0]
        if(first)this.load_panel_tab(first)
        this.element.appendChild(this.panel)
    }
    load_panel_tab(id:string){
        const tab=this.panel_tabs[id]
        if(!tab)return
        const old=this.panel_tabs[this.current_tab]
        if(old){
            old.content.style.display="none"
            old.button?.classList.remove("btn-green")
            old.button?.classList.add("btn-blue")
        }
        this.current_tab=id
        tab.content.style.display=""
        tab.button?.classList.remove("btn-blue")
        tab.button?.classList.add("btn-green")

        if(id==="items"&&this.preview_item){
            const item=this.preview_item
            this.human.play_action_animation({type:HumanAnimationType.Switch,item:this.app.menu.app.definitions.game_items.keysString[item]})
        }else if(id==="wrapping"){
            const item="ak47"
            this.human.play_action_animation({type:HumanAnimationType.Switch,item:this.app.menu.app.definitions.game_items.keysString[item]})
        }else{
            const item="fist"
            this.human.play_action_animation({type:HumanAnimationType.Switch,item:this.app.menu.app.definitions.game_items.keysString[item]})
        }

        this.human.set_hand_visual(this.human.hand)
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
            }:undefined,
            wrapping:typeof loadout.wrapping==="string"&&loadout.wrapping?defs.wrapping.getFromStringSafe(loadout.wrapping):undefined,
        }
        this.human.update_visual()
        this.human.set_hand_visual(this.human.hand)
        this.human.set_name(this.app.menu.app.save.settings.get_var("loadout_name")||"Player",defs.badges.getFromStringSafe(this.app.menu.app.save.settings.get_var("loadout_badge")))
    }
    override on_set(){
        this.app.menu.element.appendChild(this.element)
        ShowElement(this.app.menu.app.renderer.canvas)

        this.update_human()
        this.game.camera.zoom=1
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
                this.action_delay=random.float(0.5,4)
                this.human.play_action_animation({type:HumanAnimationType.Melee})
            }
        }

        this.game.camera.zoom=Numeric.lerp(this.game.camera.zoom,1.6,Numeric.dt_expo_inter(0.25,dt))
    }
}
export class MenuPlayScene extends MenuSubScene{
    gel!:BaseGEL
    element:HTMLDivElement=document.createElement("div")
    background?:CBackgrounds
    constructor(){
        super()
    }
    override on_init(): void {
        this.gel=new BaseGEL()
        this.gel.__owner=this.app.menu

        this.background=new CBackgrounds(backgrounds.smoke_2,this.element)
        this.gel.add_component(this.background)
    }
    override on_set(){
        this.app.menu.element.appendChild(this.element)
    }
    override on_unset(){
        this.element.remove()
    }
}