// Cues follow the original, unfiltered line positions. A dash leaves an
// existing hand insert, in-world activity, mail exchange or walk in charge.
// The first word is the partner. Each subsequent mark selects one line.
export const directions={
 s02:{
  n1:'dan - - wide nod elsie',
  bakery:'brown - wide close me',bakery_claim:'brown - react me -',bakery_leave:'brown close -',
  cat_look:'cat - animal',
  shop:'elsie - close granny - granny',copy_book:'granny - close',shop_menu:'granny wide',
  buy1:'elsie wide close - granny @hours nod',buy2:'hero wide close me - nod',
  buy3:'hero close bag -',buy4:'elsie granny @ledger close react',boxes:'granny wide - nod',
  radio1:'granny wide close - react',radio_plain:'granny nod',radio2:'granny close wide react -',
  radio_tell:'granny close me nod',radio_along:'granny close -',
  post1:'postman wide - close',post_no:'postman react',post_again:'postman close',
  fish1:'fisherman pull - close',fish_help:'fisherman - - close me nod react - wide',
  fish_end:'fisherman close -',fish_again:'fisherman react',
  kite_see2:'hero wide',kid_wait:'kid wide thread',kid_try:'kid - close',kite_see:'kid - - hero close hero',kid_tell:'kid close wide me nod',
  kid:'kid close',kid_fly:'kid - - - run',kid_again:'kid react',
  leave:'lawson news wide close nod away - hero',ask_strap:'hero close - react',
  ask_thanks:'hero nod',ask_tease:'hero close -',go:'hero wide'
 },
 s03:{
  hub:'hero wide',reason:'hero me me close - point worry nod wide react close nod worry close react close nod worry close point wide',
  n1:'hero - wide',n2:'hero repair - close - - react',n3:'hero point - nod',
  plans:'hero - react',tide:'hero - point',wiring:'hero - wide',catbowl:'hero - close - - nod',smallthing:'hero - react',
  clerk:'peake cap kid wide worry -',clerk_press:'peake worry - hero sill',
  clerk_deal:'peake me close me - release hero me'
 },
 s04:{
  n1:'peake watch close hero',n2:'hero - - - - close',n3:'granny hero call -',
  fix1:'hero point',fix1_left:'hero react',fix2:'hero - wide',fix2_red:'hero close worry',
  fix2_again:'hero nod',fix3:'hero - close -',fix4:'granny hero call - - hero hero',
  ret_yes:'hero nod -',lawson:'lawson - wide point close react nod',lawson_yes:'lawson close -',
  lawson_no:'lawson react -',lawson_feint:'lawson nod close',elsie_seen:'elsie door away -'
 },
 s05:{
  weeks_shot:'elsie @inquest @shutters @removePage knock -',learn_unarmed:'fisherman @ripples @bow',
  learn_visits:'elsie @envelope @tea me @cup',n3:'elsie me @removePage knock @shiftCup',
  learn_rail:'hero @rail @cup',learn_names:'elsie me close',weeks_hand:'hero @palm @removePage elsie - close',
  learn_hands:'hero @escapement nod',learn_writes:'hero - - close',n4:'postman wide elsie',
  prepare_public:'postman @evidence elsie me',prepare_pay:'postman - close me',
  prepare_seat:'elsie - close -',n4_wind:'elsie wide close',n5:'hero @hearingNotice @alarmBell wide close - - - -',
  n6_ask:'hero nod',n7:'elsie - close away'
 },
 s06:{
  n1:'hero - - - - wide fisherman',jo_ferry:'fisherman boat @rail @rail @ferry',
  lamp_look:'hero - - close',barge:'hero - - slater carver wide close',
  barge_save:'slater @rescue close me carver - hero',path:'hero - - close',outer:'hero - - nod',
  sneeze:'hero - close',bridge:'hero - - shoe close',feel_the_rail:'hero @rail reach @help',
  take:'hero close - me',top:'elsie bell close'
 },
 s07:{
  n1:'victor - seated hero',n2:'carver - call - - -',
  n3:'victor - me seated hero argue - elsie - - - slater -',
  mirror_receipt:'victor - me argue wide me',dock_witness:'hero close victor nod -',
  public_record:'victor me - close me @resumePen',pay_record:'elsie close - victor me @receipt',
  seat_record:'fisherman wide - elsie me -',legacy_record:'elsie close',
  reckon:'victor stand close lawson lawson',v_sign:'victor - worry me away',
  v_police:'lawson close cuffs nod wide',v_kill:'victor wide close - @flood @give',
  n4:'hero chair close me me wide',n5:'elsie close wide nod react chair'
 },
 s08:{
  n1:'hero - @pocket entrance - me close',n2:'hero me - - wide -',
  screen_shot:'hero - me @signed',leave_end:'hero desk - @clock',
  stay_end:'hero - desk - lamp'
 },
 s09:{
  n1:'elsie @map me - - - - - -',
  end_public:'elsie - wide close me',end_pay:'elsie - - nod',end_seat:'elsie - me close -',
  end_legacy:'elsie @ledger',sister:'elsie - - me close - - nod',
  district:'elsie - stroll - @reflections - oldStreet'
 }
};
export function directedLines(n){
  if(n.system==='notebook')return [...n.rules.map(r=>r.say),...n.fallback,...n.hints].flat();
  return n.say||[];
}
// Preserve each array identity so choice replies and nested system lines
// remain distinguishable from ordinary lines even if the text is identical.
export function cueLines(n){
  if(n.system==='silence')return [n.intro,n.pauseLine,...n.speech,...n.after,...n.actions.flatMap(a=>a.say||[])];
  const lines=directedLines(n);
  return n.backSay?[...lines,...n.backSay]:lines;
}
export function directionFor(scene,key){
  const line=directions[scene.id.slice(0,3)]?.[key];
  if(!line)return;
  const [partner,...marks]=line.split(' ');
  return {partner,marks};
}
