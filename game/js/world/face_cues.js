// One mark per spoken line in author order, including conditional replies.
// Narration never advances a speaker's expression. Text mode stays untouched.
export const expressions={C:'calm',T:'tense',A:'angry',S:'sad',W:'warm'};
export const faceCues={
  s01:{
    n2:'T',n3_curious:'S',n3_help:'C',n3_tease:'W',n4:'T',collect:'TA',struck:'TS',paid:'ATCS',
    n5:'C',n5_joke:'W',n6:'CS',n7:'C',n7_joke:'W',n9:'CW',n10:'T',n11_ok:'W',n11_panel:'WW',n11_plain:'SW'
  },
  s02:{
    bakery:'TS',bakery_claim:'TC',bakery_leave:'A',shop:'TCW',copy_book:'C',shop_menu:'W',
    buy1:'SSCT',buy2:'TCC',buy3:'T',buy4:'CSC',boxes:'WW',radio1:'WWW',radio_plain:'W',
    radio2:'CCW',radio_tell:'CWW',radio_along:'W',post1:'WC',post_take:'W',post_no:'W',post_again:'T',
    gletter1:'CTSW',gletter2:'S',fish1:'WC',fish_help:'SCCWW',fish_end:'W',fish_again:'T',
    kid_wait:'W',kid_try:'S',kite_see:'WWS',kid_tell:'WWWT',kid:'W',kid_fly:'T',kid_again:'W',
    leave:'CWTC',ask_strap:'TW',ask_thanks:'W',ask_tease:'W',go:'C'
  },
  s03:{
    reason:'CTTTACTCSWWCSSWTTTC',
    n1:'S',n2:'CTS',n3:'TC',hub:'C',plans:'S',tide:'T',wiring:'C',catbowl:'CW',smallthing:'W',
    clerk:'CTT',clerk_press:'A',clerk_deal:'CTCTC'
  },
  s04:{
    n1:'TC',n2:'T',n3:'TC',fix1:'C',fix1_left:'C',fix2:'C',fix2_red:'CW',fix2_again:'C',
    fix3:'C',fix4:'CCTA',ret_yes:'W',lawson:'CTTAT',lawson_yes:'C',lawson_no:'C',lawson_feint:'W'
  },
  s05:{
    n1:'WC',n1_stand:'W',n1_sit:'W',n2:'TCTCT',n2_refuse:'AA',n2_ask:'AW',n2_elsie:'TSS',
    turn:'CTATT',shot:'T',learn_visits:'S',gunshot:'T',froze:'T',weeks_hand:'S',
    learn_hands:'W',learn_writes:'W',n4:'CT',prepare_public:'TC',prepare_pay:'TS',
    prepare_seat:'T',n4_wind:'AC',n5:'TT',n6_ask:'W',n7:'T'
  },
  s06:{
    n1:'T',jo_ferry:'T',lamp_look:'A',barge:'AT',barge_save:'TATT',path:'T',outer:'T',
    sneeze:'W',bridge:'C',feel_the_rail:'W',take:'T',top:'T'
  },
  s07:{
    n1:'C',n2:'T',n3:'C',mirror_receipt:'CAC',dock_witness:'TAC',public_record:'CAC',
    pay_record:'CTC',seat_record:'TCC',reckon:'AT',v_sign:'TC',v_police:'CC',v_kill:'T',
    n4:'TSS',n5:'CCSW'
  },
  s08:{night:'SSTSW',night_shot:'STASW',night_hand:'TTSWW',n1:'S',leave_end:'W',stay_end:'W'},
  s09:{end_public:'WW',end_pay:'W',end_seat:'TC',sister:'SWW'}
};

export function spokenLines(node){
  const notebook=node.system==='notebook'?[...node.rules.map(r=>r.say),...node.fallback,...node.hints].flat():[];
  return [...notebook,...(node.say||[]),...(node.speech||[]),...(node.actions||[]).flatMap(a=>a.say||[])]
    .filter(l=>l[0]!=='narr');
}

export function expressionFor(scene,node,line){
  if(line[0]==='narr')return 'calm';
  const key=Object.keys(scene.nodes).find(id=>scene.nodes[id]===node);
  const score=faceCues[scene.id.slice(0,3)]?.[key];
  return expressions[score?.[spokenLines(node).indexOf(line)]]||'calm';
}
