import { UIRoot } from "common/engine/web.ts";
import { type Application } from "../main/app.ts";
import { AdditionalInfoUI } from "../ui/additional_info.ts"
import { FeedUI } from "./feed.ts";
import { GameOverUI } from "./game_over.ts";
import { GroupUI } from "./group.ts";
import { type GameScene } from "../instances/gel.ts";
import { type PlayScene } from "../scenes/play/scene.ts";
import { HumanUIModule } from "./player/human_ui.ts";
import { MobileUI } from "./mobile.ts";
import { EmoteWheelUI } from "./player/emote_wheel.ts";
import { InformationBoxUI } from "./information_box.ts";
import { is_mobile } from "../main/config.ts";
import { BottomLeftModule } from "./player/bottom_left_container.ts";
import { InventoryUI } from "./player/inventory.ts";
export class GameSceneUI extends UIRoot<Application>{
    scene:GameScene
    additional_info:AdditionalInfoUI
    feed:FeedUI
    
    constructor(scene:GameScene){
        super(scene.app,document.querySelector("#game-ui") as HTMLDivElement)
        this.scene=scene

        this.additional_info=new AdditionalInfoUI(scene)
        this.add(this.additional_info)
        this.feed=new FeedUI(scene)
        this.add(this.feed)
    }
}
export class PlaySceneUI extends GameSceneUI{
    declare scene:PlayScene
    game_over!:GameOverUI

    human_ui:HumanUIModule[]=[]
    mobile_ui?:MobileUI
    emote_wheel!:EmoteWheelUI
    information_box!:InformationBoxUI
    group!:GroupUI

    constructor(scene:PlayScene){
        super(scene as GameScene)

        if(is_mobile)this.mobile_ui=new MobileUI()

        this.emote_wheel=new EmoteWheelUI()

        this.game_over=new GameOverUI(scene)
        this.add(this.game_over)
        this.information_box=new InformationBoxUI(this.scene)
        this.add(this.information_box)
        this.group=new GroupUI(this.scene)
        this.add(this.group)


        this.human_ui=[new InventoryUI(),new BottomLeftModule(),this.emote_wheel]
        if(this.mobile_ui)this.human_ui.push(this.mobile_ui)
        for(const m of this.human_ui)this.add(m)
    }
}