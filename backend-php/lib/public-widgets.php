<?php
declare(strict_types=1);

/* Fixed providers only. Public reference cache is outside the web root. */
function tj_public_fetch(string $url): array {
    if (!function_exists('curl_init')) throw new RuntimeException('provider_unavailable');
    $body = ''; $c = curl_init($url);
    curl_setopt_array($c, [CURLOPT_TIMEOUT=>8, CURLOPT_CONNECTTIMEOUT=>4, CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,
        CURLOPT_FOLLOWLOCATION=>false, CURLOPT_USERAGENT=>'Toojibee/1.0 (https://github.com/danielmodir/avand-website)', CURLOPT_HTTPHEADER=>['Accept: application/json'],
        CURLOPT_WRITEFUNCTION=>function ($curl, string $chunk) use (&$body): int { if (strlen($body)+strlen($chunk)>1000000) return 0; $body.=$chunk; return strlen($chunk); }]);
    $ok=curl_exec($c); $status=curl_getinfo($c,CURLINFO_HTTP_CODE); curl_close($c);
    if ($ok===false || $status!==200) throw new RuntimeException('provider_unavailable');
    $data=json_decode($body,true,512,JSON_THROW_ON_ERROR);
    if (!is_array($data)) throw new RuntimeException('invalid_provider');
    return $data;
}
function tj_public_stamp($value): string {
    if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:\d{2})?$/D',$value)) throw new RuntimeException('invalid_timestamp');
    $date=new DateTimeImmutable($value,new DateTimeZone('UTC'));
    $errors=DateTimeImmutable::getLastErrors();
    if ($errors && ($errors['warning_count'] || $errors['error_count'])) throw new RuntimeException('invalid_timestamp');
    if ($date->getTimestamp()>time()+300) throw new RuntimeException('invalid_timestamp');
    return $date->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d\TH:i:s\Z');
}
function tj_public_cached(string $key, int $ttl, callable $loader): array {
    $dir=tj_data_dir().'/public-widgets';
    if (!is_dir($dir) && !@mkdir($dir,0700,true)) throw new RuntimeException('cache_unavailable');
    // At most 128 opaque cache files; no account or precise device location enters them.
    $files=glob($dir.'/*.json')?:[];
    if (count($files)>=128) { usort($files,fn($a,$b)=>filemtime($a)<=>filemtime($b)); foreach(array_slice($files,0,count($files)-127) as $old) @unlink($old); }
    $path=$dir.'/'.hash('sha256',$key).'.json'; $lock=fopen($dir.'/cache.lock','c');
    if (!$lock || !flock($lock,LOCK_EX)) throw new RuntimeException('cache_unavailable');
    try {
        $saved=is_file($path)?json_decode((string)file_get_contents($path),true):null;
        $age=is_array($saved)?time()-(int)($saved['at']??0):PHP_INT_MAX;
        if ($age<$ttl && is_array($saved['data']??null)) return $saved['data'];
        try { $data=$loader(); }
        catch(Throwable $e) { if($age<86400 && is_array($saved['data']??null)) return array_merge($saved['data'],['stale'=>true]); throw new RuntimeException('provider_unavailable'); }
        file_put_contents($path,json_encode(['at'=>time(),'data'=>$data],JSON_THROW_ON_ERROR),LOCK_EX);@chmod($path,0600);
        return $data;
    } finally { flock($lock,LOCK_UN);fclose($lock); }
}
function tj_public_market_data(): array {
    return tj_public_cached('market',600,function (): array {
        $data=tj_public_fetch('https://nerkhara.com/api/v1/latest.json');$items=[];
        foreach (['usd','eur','silver-999','gold-18k'] as $id) foreach (($data['items']??[]) as $row) {
            if (($row['id']??null)!==$id || ($row['unit']??null)!=='IRT') continue;
            $price=$row['price']??null;
            if (!(is_int($price)||is_float($price)) || !is_finite((float)$price) || $price<=0) continue;
            $stamp=tj_public_stamp($row['updated_utc']??null);
            $items[]=['id'=>$id,'price_toman'=>$price,'updated_at'=>$stamp,'stale'=>($row['stale']??false)===true || time()-strtotime($stamp)>3600];break;
        }
        if (!$items) throw new RuntimeException('empty_market');
        return ['items'=>$items,'source'=>'NerkhAra','source_url'=>'https://nerkhara.com/','stale'=>false];
    });
}
function tj_public_market(): void {
    try { $data=tj_public_market_data(); }
    catch(Throwable $e) { tj_fail(503,'public_data_unavailable'); }
    header('Cache-Control: public, max-age=60');tj_json($data);
}
function tj_met_weather(float $lat, float $lon): array {
    $query=http_build_query(['lat'=>$lat,'lon'=>$lon]);
    $rows=tj_public_fetch('https://api.met.no/weatherapi/locationforecast/2.0/compact?'.$query)['properties']['timeseries']??[];
    $row=null; $selectedTime=0;
    foreach($rows as $item){
        $stamp=strtotime($item['time']??'');
        if($stamp!==false && $stamp<=time()+300 && $stamp>$selectedTime){$row=$item;$selectedTime=$stamp;}
    }
    $data=$row['data']??[];
    $value=$data['instant']['details']['air_temperature']??null;
    if(!(is_int($value)||is_float($value)) || !is_finite((float)$value)) throw new RuntimeException('invalid_weather');
    $symbol=$data['next_1_hours']['summary']['symbol_code']??$data['next_6_hours']['summary']['symbol_code']??'';
    $code=3;
    foreach(['thunder'=>95,'snow'=>71,'sleet'=>71,'rain'=>61,'fog'=>45,'clearsky'=>0,'fair'=>1] as $part=>$label){
        if(str_contains($symbol,$part)){$code=$label;break;}
    }
    return ['temperature'=>$value,'code'=>$code,'updated_at'=>tj_public_stamp($row['time']),
        'source'=>'MET Norway','stale'=>false];
}
function tj_public_weather(): void {
    $lat=filter_var($_GET['lat']??null,FILTER_VALIDATE_FLOAT);$lon=filter_var($_GET['lon']??null,FILTER_VALIDATE_FLOAT);
    if ($lat===false || $lat===null || $lon===false || $lon===null || !is_finite($lat) || !is_finite($lon) || abs($lat)>90 || abs($lon)>180) tj_fail(400,'invalid_coordinates');
    $lat=round($lat,1);$lon=round($lon,1);
    tj_throttle('public-weather',$_SERVER['REMOTE_ADDR']??'',30,3600);
    $key=(string)((tj_config()['open_meteo_api_key']??'') ?: (getenv('OPEN_METEO_API_KEY') ?: ''));
    try {
        $data=tj_public_cached('weather:'.$lat.':'.$lon,900,function () use($lat,$lon,$key): array {
            if ($key==='') return tj_met_weather($lat,$lon);
            $query=http_build_query(['latitude'=>$lat,'longitude'=>$lon,'current'=>'temperature_2m,weather_code','timezone'=>'GMT','forecast_days'=>1,'apikey'=>$key]);
            $row=tj_public_fetch('https://customer-api.open-meteo.com/v1/forecast?'.$query)['current']??[];
            $temperature=$row['temperature_2m']??null;
            if (!(is_int($temperature)||is_float($temperature)) || !is_finite((float)$temperature) || !is_int($row['weather_code']??null)) throw new RuntimeException('invalid_weather');
            return ['temperature'=>$temperature,'code'=>$row['weather_code'],'updated_at'=>tj_public_stamp($row['time']??null),'source'=>'Open-Meteo','source_url'=>'https://open-meteo.com/','stale'=>false];
        });
    } catch(Throwable $e) { tj_fail(503,'public_data_unavailable'); }
    header('Cache-Control: no-store');tj_json($data);
}
