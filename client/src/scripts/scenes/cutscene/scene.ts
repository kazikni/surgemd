import { ColorM, CutsceneCommand, Scene } from "common/engine/core.ts";
import { CutsceneManager } from "common/engine/web/misc/cutscene.ts";
import { type Application } from "../../main/app.ts";
import { default_cutscene_theme } from "common/scripts/config/background_effect.ts";
import { HideElement, ShowElement } from "common/engine/web.ts";
import { type CharacterOption } from "common/scripts/net/level.ts";

export class CutsceneScene extends Scene{
    declare app:Application

    manager!:CutsceneManager
    div:HTMLDivElement=document.createElement("div")
    selector:HTMLDivElement=document.createElement("div")

    override on_init(): void {
        this.div.id="history-overlay"
        HideElement(this.div)
        document.body.appendChild(this.div)

        this.manager=new CutsceneManager(this.app.resources,this.app.sounds,this.app.input,this.app.translation)
        this.manager.initialize(this.div)
        this.manager.default_theme=default_cutscene_theme

        this.selector.className="character-selector-screen"
        HideElement(this.selector)
        this.div.appendChild(this.selector)
    }

    override on_set(): void {
        ShowElement(this.div)
        this.manager.clear_content()
    }
    override on_unset(): void {
        this.manager.clear_content()
        this.clear_selector()
        HideElement(this.div)
    }

    hold(){
        this.manager.clear_content()
        ShowElement(this.div)
    }
    release(){
        if(this.app.scene!==this)HideElement(this.div)
    }

    show_cutscene(cutscene:CutsceneCommand[],time_scale?:number){
        return this.manager.play(cutscene,time_scale)
    }

    select_character(characters:CharacterOption[]):Promise<number>{
        this.selector.innerHTML=`
<h1 class="character-title"></h1>
<div class="character-list"></div>
<p class="character-description"></p>
<button class="btn-blue character-confirm"></button>`
        const list=this.selector.querySelector(".character-list") as HTMLDivElement
        const description=this.selector.querySelector(".character-description") as HTMLParagraphElement
        const confirm=this.selector.querySelector(".character-confirm") as HTMLButtonElement

        const title=this.selector.querySelector(".character-title") as HTMLHeadingElement
        title.innerText=this.app.translation.get("menu.character-selector.title")
        confirm.innerText=this.app.translation.get("menu.character-selector.select")

        let selected=0
        const cards=characters.map((c,i)=>{
            const card=document.createElement("div")
            card.className="character-card"
            card.style.setProperty("--character-color",ColorM.number2hex(c.color))

            const icon=document.createElement("img")
            icon.src=c.icon
            icon.draggable=false
            const name=document.createElement("h2")
            name.innerText=c.name

            card.append(icon,name)
            card.onclick=()=>select(i)
            list.appendChild(card)
            return card
        })
        const select=(index:number)=>{
            selected=index
            cards.forEach((c,i)=>c.classList.toggle("selected",i===index))
            description.innerText=characters[index].description
        }
        select(0)
        ShowElement(this.selector)

        return new Promise<number>((resolve)=>{
            confirm.onclick=()=>{
                this.clear_selector()
                resolve(selected)
            }
        })
    }
    private clear_selector(){
        this.selector.innerHTML=""
        HideElement(this.selector)
    }
}
