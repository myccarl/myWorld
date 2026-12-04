// Resolve a choice label to a possible player line. Only authored replies
// have recordings. Some branches already repeat the reply in dialogue.
export function spokenChoice(choice,nodes){
  const label=choice.text??'';
  const text=label.match(/「([^「」]+)」(?:（[^）]*）)?$/u)?.[1]??label.replace(/（[^）]*）$/u,'').trim();
  const first=nodes[choice.goto]?.say?.[0];
  return text && !(first?.[0]==='me'&&first[1]===text) ? text : null;
}
