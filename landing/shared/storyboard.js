const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
// Each chapter has a long, motionless reading interval. Text leaves before the
// next camera move starts; reverse scrolling uses the exact same state.
export const restingProgress=[0,1.70,2.42,3.04,4.10,5];
export function storyFrame(index,local){
 const current=restingProgress[index],next=index===0?.60:restingProgress[Math.min(index+1,5)];
 const entry=index===1&&local<.34?.60+(current-.60)*smooth(local/.34):current;
 const travel=smooth((local-.78)/.22);
 return {progress:entry+(next-current)*travel,opacity:index===0?1:smooth(local/.055)*(1-smooth((local-.68)/.10)),travel};
}
