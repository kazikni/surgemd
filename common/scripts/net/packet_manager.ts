import { PacketsManager } from "../../engine/core.ts";
import { GameoverPacket } from "./gameover_packet.ts";
import { InputPacket } from "./input_packet.ts";
import { JoinPacket } from "./main_packet.ts";

export function make_packet_manager():PacketsManager{
    const pm=new PacketsManager()
    pm.add_packet(JoinPacket)
    pm.add_packet(InputPacket)
    pm.add_packet(GameoverPacket)
    return pm
}

export const PacketManager:PacketsManager=make_packet_manager()
