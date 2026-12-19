// Strip the client's estimated output reservation so the backend computes the
// exact output budget from its own templated prompt count. Only enable for
// backends whose default max_tokens fills the remaining window (vLLM).
// Never touches network behavior, non-JSON bodies, or successful responses.
export function serverOutputBudgetFetch(fetchImpl,record=()=>{}) {
  return async (url,init)=>{
    if(typeof init?.body!=='string'||init.signal?.aborted)return fetchImpl(url,init);
    let body;
    try{body=JSON.parse(init.body);}catch{return fetchImpl(url,init);}
    if(!body||(body.max_tokens===undefined&&body.max_completion_tokens===undefined))return fetchImpl(url,init);
    const stripped={max_tokens:body.max_tokens,max_completion_tokens:body.max_completion_tokens};
    delete body.max_tokens;delete body.max_completion_tokens;
    record({reason:'server_output_budget',stripped,note:'backend derives max_tokens from its own exact prompt count'});
    return fetchImpl(url,{...init,body:JSON.stringify(body)});
  };
}
