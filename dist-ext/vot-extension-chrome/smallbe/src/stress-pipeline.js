import {stressWordPattern} from './frontend.js';
import {applyStressML} from './stress-ml.js';

// StressUsual: only a single о/ё gives an unambiguous stress. Never replace a
// user's accent, even when it disagrees with this rule or a dictionary.
export function applyUsualStress(text) {
  return text.replace(stressWordPattern,word=>{
    if(word.includes('\u0301')) return word;
    const positions=Array.from(word.matchAll(/[оё]/giu),match=>match.index);
    if(positions.length!==1) return word;
    const at=positions[0]+1;
    return word.slice(0,at)+'\u0301'+word.slice(at);
  });
}

// Same full-word lookup as StressNoHomographs/StressStat; preserve initial
// capitalization using BelVoice's word_match_case convention.
export function applyStressDictionary(text,dictionary) {
  return text.replace(stressWordPattern,word=>{
    if(word.includes('\u0301')) return word;
    const stressed=dictionary[word] ?? dictionary[word.toLowerCase()];
    if(stressed===undefined || stressed===null || stressed==='') return word;
    if(typeof stressed==='number') {
      // Same integer payload and vowel order as upstream set_stress_from_start.
      let position=stressed;
      if(!Number.isInteger(position) || position<0) return word;
      for(const vowel of word.matchAll(/[ёуеыаоэяію]/giu)) {
        if(position--===0) {
          const at=vowel.index+1;
          return word.slice(0,at)+'\u0301'+word.slice(at);
        }
      }
      return word;
    }
    if(stressed.replaceAll('\u0301','').toLowerCase()===word.toLowerCase()) {
      let at=0;
      const chars=Array.from(word);
      return Array.from(stressed,c=>c==='\u0301'?c:chars[at++]).join('');
    }
    return word[0]!==word[0].toLowerCase() && stressed[0]===stressed[0].toLowerCase()
      ? stressed[0].toUpperCase()+stressed.slice(1) : stressed;
  });
}

export async function applyStressPipeline(text,{dictionary,statistics,predictSegment,isKnownWord=()=>false,useML=true}) {
  const stageCounts={usual:0,dictionary:0,statistical:0,ml:0};
  const stage=(name,apply)=>{
    const before=(text.match(/\u0301/gu) ?? []).length;
    text=apply(text);
    stageCounts[name]=(text.match(/\u0301/gu) ?? []).length-before;
  };
  stage('usual',applyUsualStress);
  stage('dictionary',value=>applyStressDictionary(value,dictionary));
  stage('statistical',value=>applyStressDictionary(value,statistics));
  if(!useML) return {text,applied:[],skippedKnown:0,stageCounts};
  // Text-only engines need explicit accents, so by default unresolved words
  // remain eligible for ML. Phoneme engines pass their G2P dictionary guard:
  // a known word must reach G2P unchanged rather than receive an ML guess.
  const result=await applyStressML(text,{isKnownWord,predictSegment,skipImplicitStress:false});
  stageCounts.ml=(result.text.match(/\u0301/gu) ?? []).length-(text.match(/\u0301/gu) ?? []).length;
  return {...result,stageCounts};
}
