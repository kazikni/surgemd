import { ClientScene2D, ClientSceneObject2D, ReverbSend } from "common/engine/web.ts"
import { BaseGELO, SceneGELO } from "common/engine/core.ts"
import { type Application } from "../main/app.ts"
import { type CC_GameMap } from "./gelo/map.ts"
import { type Human } from "./objects/human/human.ts"
import { type AdditionalInfoUI } from "../ui/additional_info.ts"

export class GameObject extends ClientSceneObject2D{
    declare app:Application
    declare scene:GameScene
    can_interact(_user:Human):boolean{
        return false
    }
    interaction_message():string{return ""}
}
export class GameGELO extends BaseGELO implements SceneGELO{
    declare app: Application
    declare scene: GameScene
}
export class GameScene extends ClientScene2D<GameObject,GameGELO> {
    declare app:Application
    map!:CC_GameMap
    additional_info?:AdditionalInfoUI
    global_interpolation?:number
    ntps:number=32
    can_act:boolean=true
    communication_mode:boolean=false
    get_reverb(layer:number):ReverbSend[]|undefined{return}
}