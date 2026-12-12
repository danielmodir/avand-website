/* Integer toman: distribute the remainder without inventing or losing money. */
const FinanceInstallments=(()=>{
  function schedule(total,count,first){
    const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(first||'');
    if(!Number.isSafeInteger(total)||total<1||total>9000000000000000||!Number.isInteger(count)||count<1||count>360||count>total||!match)throw Error('validation_error');
    const y=Number(match[1]),m=Number(match[2])-1,d=Number(match[3]),check=new Date(y,m,d,12);
    if(y<1000||y>9968||check.getFullYear()!==y||check.getMonth()!==m||check.getDate()!==d)throw Error('validation_error');
    return Array.from({length:count},(_,index)=>{const month=new Date(y,m+index,1,12),last=new Date(month.getFullYear(),month.getMonth()+1,0,12).getDate();return {index,due_date:dateKey(new Date(month.getFullYear(),month.getMonth(),Math.min(d,last),12)),amount_toman:Math.floor(total/count)+(index<total%count?1:0)};});
  }
  function principal(perPayment,count){
    const total=perPayment*count;
    if(!Number.isSafeInteger(perPayment)||perPayment<1||!Number.isInteger(count)||count<1||count>360||!Number.isSafeInteger(total)||total>9000000000000000)throw Error('invalid_amount');
    return total;
  }
  return {schedule,principal};
})();
