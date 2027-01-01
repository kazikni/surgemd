import { Vec2 } from "common/engine/core.ts";
import { GameObjectDef } from "common/scripts/definitions/game_defs.ts";
import { type DamageReason } from "common/scripts/definitions/utils.ts";
import { SimObject } from "../../../main/base.ts";

export type DamageParams={
    amount:number
    owner?:ProjectileOwner
    source?:GameObjectDef
    reason?:DamageReason
    position?:Vec2
    direction?:number
    critical?:boolean
    penetration?:number
    resistence?:number
    on_die?(obj:ProjectileOwner,params:DamageParams):Promise<void|boolean>
}
export type ProjectileOwner={
    dead?:boolean
}&SimObject

export type SimObjectDamageable=SimObject&{damage?(params:DamageParams):void}

export class Projectile extends SimObject{
    owner?:ProjectileOwner
    source?:GameObjectDef
    on_create(args:any={}){
        if(args.position)this.position=args.position
        if(args.source)this.source=args.source
        if(args.owner)this.owner=args.owner
    }
}