// A chapter using Petra may retire the ally as a real combat faction
// without pretending that the allied territory was taken by siege.
export function retirePetraToCrown(state) {
    const {crown,petra}=state.factions;
    if(!petra?.active||!crown)return false;
    for(const tile of state.tiles) {
        if(tile.unit?.hp>0 && tile.unit.camp===petra)tile.unit.camp=crown;
        if(tile.camp===petra)tile.setCampWithFade(crown);
        if(tile.installation?.campKey===petra.id)tile.installation.campKey=crown.id;
        if(tile.fieldFortification?.campKey===petra.id)tile.fieldFortification.campKey=crown.id;
    }
    // The configured seats count elapsed rounds. The native turn pointer
    // skips this inactive seat without rewriting cooldowns, history or timers.
    petra.active=petra.participatesInTurns=false;
    // The dormant clock seat no longer receives automatic card grants.
    if(state.playerHands)delete state.playerHands[petra.id];
    return true;
}
