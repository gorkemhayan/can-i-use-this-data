// each line is one idea in English, Polish and Turkish, I only write the start of longer words
export const IDEAS = `
  price cost fare fee charge cena cen cene koszt oplat fiyat ucret bedel maliyet
  amount sum total value kwot wartosc lacz razem tutar toplam deger
  revenue sales turnover income sold sprzedaz przychod obrot satis ciro gelir hasilat
  profit margin zysk marz kar karlilik
  salary wage pay pensj wynagrodz placa zarobk maas ucret
  discount rabat znizk upust indirim iskonto
  tax vat podat vergi kdv
  quantity qty count number volume num ilosc liczb licz adet miktar sayi sayisi
  date day data dzien dnia dni tarih gun
  time hour czas godzin zaman saat
  month miesiac miesiec ay aylik
  year rok roku lat rocznik yil yillik
  week tydzien tygodn hafta
  season quarter sezon kwartal mevsim ceyrek
  name nazw imie isim adi ad
  surname last+name nazwisk soyad
  title tytul baslik unvan
  identifier id key unique identyfikat numer klucz unikal kimlik numara no benzersiz essiz
  code kod
  customer client user buyer klient uzytkown kupuj nabywc musteri kullanici alici
  order purchase transaction zamowien zakup transakcj siparis alisveris islem
  product item article goods produkt towar artykul urun mal
  category type kind class group kategor typ rodzaj klas grup tur tip sinif kategori
  brand make manufacturer producer mark producent marka uretici
  city town miast miejscow sehir il kent
  country nation kraj panstw ulke
  region province state voivodeship wojewodztw obszar bolge eyalet
  district county powiat dzielnic gmin ilce semt mahalle
  address street adres ulic sokak cadde
  postal zip postcode kod+poczt posta+kod
  latitude lat szerokosc+geograf enlem
  longitude lon lng dlugosc+geograf boylam
  distance odleglosc dystans mesafe uzaklik
  elevation altitude height wysokosc rakim yukseklik irtifa
  age wiek wieku yas yasi
  birth dob born urodz dogum
  sex gender plec plci cinsiyet
  death deaths died zgon smier olum vefat
  survived survival przezy hayatta kurtul
  education wyksztalc edukac egitim ogrenim
  marital married cywiln malzen medeni evli
  job occupation profession zawod stanowisk meslek unvan pozisyon
  department dzial oddzial departman bolum birim
  employee worker staff pracownik calisan personel
  pregnancies pregnancy pregnant ciaz hamile gebelik
  weight mass wag mas agirlik kilo
  blood+pressure cisnien+krwi tansiyon kan+basinc
  glucose sugar glukoz cukier cukr seker
  disease diagnosis illness chorob diagnoz rozpozna hastalik tani teshis
  patient pacjent hasta
  insurance policy ubezpiecz polis sigorta police
  claim damage loss szkod odszkod hasar talep
  loan credit kredyt pozyczk kredi borc
  balance saldo bakiye
  account konto kont rachun hesap
  bank banka
  payment paid platnosc zaplat odeme
  card kart
  fraud oszust dolandir sahte
  default overdue niesplac zaleg temerrut gecik
  churn left attrition exited odejsc odszedl rezygnac ayril terk kayip kaybedil
  contract agreement umow sozles kontrat
  tenure stay staz abonelik+sure
  subscription plan abonament abonelik
  phone mobile tel telefon
  email mail eposta
  internet network siec ag
  rating score grade ocen punkt not notu skor
  review comment feedback opin recenz komentarz yorum degerlendirme
  text content body message tekst tresc wiadomosc metin icerik mesaj
  label sentiment target outcome etykiet sentyment cel wynik etiket duygu hedef sonuc
  question query pytan zapytan soru sorgu
  answer response reply odpowied cevap yanit
  context passage paragraph kontekst fragment akapit baglam paragraf
  prompt instruction instrukc polecen talimat komut
  language jezyk dil
  word words slow kelime sozcuk
  temperature temp temperatur sicaklik
  rain precipitation rainfall opad deszcz yagis yagmur
  wind wiatr ruzgar
  humidity wilgotn nem
  pressure cisnien basinc
  snow snieg kar
  pollution air+pollution hava+kirlilik zanieczyszcz+powietrz air+quality pm+10 pm+25 pm+2 zanieczyszcz jakosc+powietrz kirlilik hava+kalite
  station stacj istasyon
  stop przystan durak
  route line tras lini hat guzergah
  vehicle car pojazd samochod aut arac araba otomobil
  engine motor silnik
  gearbox transmission skrzyn+bieg sanziman vites
  fuel petrol diesel paliw yakit benzin
  mileage odometer przebieg kilometre
  speed velocity predkosc hiz
  accident crash collision wypad kolizj kaza carpisma
  ship vessel boat stat statek statk gemi tekne
  port harbour harbor liman
  departure odjazd wyjazd kalkis
  arrival delivery delivered przyjazd dostaw varis teslim
  delay late opoznien gecikme
  area surface size space powierzchn metraz alan yuzolcum metrekare
  room rooms bedroom pokoj pokoi sypialn oda
  floor storey pietr kat
  house home property flat apartment mieszkan dom nieruchomos ev konut daire
  building budyn bina
  owner wlasciciel sahip sahibi
  energy electricity power energ prad moc elektr enerji guc
  generation production output produkc wytwarz generac uretim
  consumption demand load usage zuzyc zapotrzeb pobor obciazen tuketim talep yuk
  renewable wind solar oze odnawial fotowolta yenilenebilir gunes
  magnitude strength magnitud buyukluk siddet
  depth glebokosc derinlik
  population inhabitants people ludnos mieszkanc osob nufus kisi insan
  temperature+min minimum min najmniej minimal en+dusuk
  maximum max najwiek maksymal en+yuksek maksimum azami
  average mean avg sredni ortalama
  percent share ratio rate pct udzial procent odset wskaznik oran yuzde pay
  status state condition stan durum
  description note opis uwag aciklama tanim
  source origin zrodl pochodz kaynak
  channel platform kanal
  shop store sklep magaza dukkan
  category+product
  team club druzyn klub takim kulup
  player zawodnik gracz oyuncu futbolcu
  goal goals bramk gol
  match game mecz gra mac oyun
  win won winner wygran zwyciez galibiyet kazan
  exchange+rate currency kurs walut kur doviz
  close closing zamkniec kapanis
  open opening otwarc acilis
  stock share akcj hisse
  start begin first poczat pierwsz rozpoczec baslangic ilk
  end finish last koniec koncow ostatni zakonczen bitis son
  is+missing missing brak nieznan eksik bilinmeyen
  image photo picture zdjec obraz fotograf resim gorsel
  ticket bilet
  passenger pasazer yolcu
  siblings spouse rodzenstw malzon kardes es+sayisi
  parents children rodzic dziec ebeveyn cocuk
  cabin kabin kamara
  species gatun tur
  forest wood las lesn drzewostan orman
  soil ground gleb grunt toprak zemin
  student pupil uczen ogrenci
  school szkol okul
  university uczeln uniwersyt universite
  book ksiazk kitap
  author autor yazar
  film movie sinema
  attachment file zalaczn plik ek+dosya ekler dosya
  parent superior nadrzedn ust+kategor ust+menu ust ebeveyn
  child children sub podrzedn dziec alt cocuk
  partner contact contractor kontrahent kontakt ortak kisi+kart irtibat
  section page sekcj stron bolum sayfa
  default defaults domyslna domyslne domyslny varsayilan
  custom niestandard wlasny ozel
  model
  field column pole pola kolumn alan sutun
  form formularz
  task zadan gorev
  project projekt proje
  stage phase step etap faz krok asama adim evre
  deadline due termin son+tarih teslim+tarih bitis+tarih vade
  priority priorytet oncelik
  active enabled aktywn wlaczon aktif etkin
  archived archiwal arsiv
  hidden visible widoczn ukryt gorunur gizli
  allow allowed permission access dozwol pozwol dostep uprawnien izin erisim yetki
  required mandatory wymagan obowiazk zorunlu gerekli
  optional opcjonal istege+bagli
  automatic auto automatycz otomatik
  manual reczn manuel elle
  created creation utworzen zalozen olusturul
  updated modified changed aktualizacj zmodyfik zmian guncelle degistir
  deleted removed usuniet skasowan silin
  approved approval accepted zatwierdz zaakcept onay kabul
  rejected refused odrzuc odmow red reddedil
  cancelled canceled anulowan iptal
  confirmed potwierdz teyit onaylan
  expected planned scheduled oczekiwan planowan przewidywan beklenen planlanan tahmini
  actual real rzeczywist faktyczn gercek fiili
  estimated predicted forecast szacowan prognoz tahmin ongoru
  remaining left pozostal kalan
  total+hours laczn+godzin toplam+saat
  duration length czas+trwan dlugosc sure uzunluk
  width szerokosc genislik
  absence leave holiday vacation nieobecn urlop izin tatil
  attendance obecnosc frekwencj katilim devam
  schedule calendar timetable harmonogram kalendarz rozklad takvim program tarife
  shift zmiana vardiya
  manager supervisor boss kierownik przeloz menedzer yonetici mudur
  company firm firma firmy spolk przedsiebiorst sirket
  branch oddzial filia sube
  office biuro urzad ofis
  supplier vendor provider seller dostawc sprzedawc tedarikci satici saglayici
  buyer purchaser kupujac nabywc alici
  agent broker posrednik acente araci
  driver kierowc surucu sofor
  doctor physician lekarz doktor hekim
  hospital clinic szpital klinik hastane
  teacher nauczyciel ogretmen
  invoice bill faktur rachunek fatura
  receipt paragon pokwitow fis makbuz
  debt liability dlug zadluzen zobowiaz borc yukumluluk
  installment instalment annuity rat rata raty taksit
  interest odsetk oprocentow faiz
  deposit wplat depozyt lokat mevduat yatir
  withdrawal wyplat cekim para+cekme
  transfer przelew havale aktarim
  cash gotowk nakit
  currency walut para+birim doviz
  budget budzet butce
  investment inwestycj yatirim
  capital kapital sermaye
  expense expenditure wydat gider harcama masraf
  subtotal net netto
  gross brutto brut
  unit units jednostk birim
  piece sztuk parca adet
  package parcel paczk opakow paket koli
  cargo freight ladunek towar+ladun yuk kargo navlun
  container kontener konteyner
  warehouse storage stock+level magazyn skladow depo ambar
  inventory stock stan+magazyn zapas stok envanter
  shipment shipping shipped wysylk przesylk gonderi sevkiyat nakliye
  return returned refund zwrot iade
  warranty guarantee gwaranc garanti
  defect fault failure usterk wad awari kusur ariza hata
  error mistake blad bledu hata yanlis
  warning alert ostrzez uyari alarm
  risk ryzyk
  safety security bezpieczenst guvenlik
  quality jakosc kalite
  condition stan+tech durum kondisyon
  material tworzyw malzeme
  color colour kolor barw renk
  size rozmiar wielkosc beden boyut ebat
  shape ksztalt sekil bicim
  format bicim
  version wersj surum versiyon
  reference referenc odwolan referans
  link url address+web odnosnik adres+www baglanti
  website site page+url witryn stron+internet web+sitesi
  domain domen alan+adi
  password haslo hasla sifre parola
  session visit sesj wizyt oturum ziyaret
  click clicks klikn tiklama tik
  view views wyswietl odslon goruntulen izlen
  download downloads pobran indirme
  like likes polubien begeni
  follower followers obserwuj takipci
  share+social udostepn paylasim
  tag tags znacznik etiket
  topic subject temat konu
  keyword keywords slow+klucz anahtar+kelime
  sentence zdanie zdan cumle
  document documents dokument belge dokuman
  article news artykul wiadom haber makale
  event wydarzen zdarzen olay etkinlik
  location place position miejsce lokaliz polozen konum yer
  room+number numer+pokoj oda+numara
  neighborhood neighbourhood sasiedzt osiedl mahalle semt
  road highway drog szos yol karayol
  bridge most kopru
  river rzek nehir
  sea ocean morz deniz okyanus
  lake jezior gol
  mountain gor szczyt dag
  island wysp ada
  beach plaz plaj
  airport lotnisk havaalan havaliman
  airline linia+lotnicz lotnicz havayol
  flight lot lotu lotow ucus
  train pociag tren
  bus autobus otobus
  tram tramwaj tramvay
  bicycle bike rower bisiklet
  traffic ruch+drog natezen+ruch trafik
  parking garage garaz otopark garaj
  kitchen kuchni mutfak
  bathroom bath lazienk banyo
  balcony terrace balkon taras teras
  garden yard ogrod ogrodek bahce
  basement piwnic bodrum
  roof dach cati
  wall scian duvar
  window okno okna pencere
  door drzwi kapi
  heating ogrzewan isitma
  cooling air+conditioning klimatyz klima sogutma
  water wod wody su suyu
  gas gaz
  oil olej rop+naft yag petrol
  coal wegiel wegla komur
  steel iron stal zelaz celik demir
  waste odpad smiec atik
  emission emissions emisj emisyon salim
  carbon co2 dwutlen wegla+emis karbon
  noise halas gurultu
  light daylight swiatl oswietl isik aydinlat
  sun sunshine slonc nasloneczn gunes
  cloud clouds zachmurz chmur bulut
  fog visibility mgla widoczn sis gorus
  storm thunder burz firtina
  flood powodz sel taskin
  earthquake quake trzesien deprem
  fire pozar yangin
  drought susz kuraklik
  animal zwierz hayvan
  dog dogs pies psa kopek
  cat+animal kot kedi
  bird birds ptak kus
  fish ryb balik
  tree trees drzew agac
  plant plants roslin bitki
  fruit owoc meyve
  vegetable warzyw sebze
  meat mies et+urun
  milk mlek sut
  bread chleb ekmek
  wine wino wina sarap
  beer piwo piwa bira
  coffee kaw kahve
  sugar+food cukier seker
  salt sol tuz
  calories energy+kcal kalori
  protein bialk
  fat tluszcz yag
  food meal zywnosc jedzen posilek gida yemek
  restaurant restauracj restoran lokanta
  menu
  hotel otel
  booking reservation booked rezerwacj zarezerw rezervasyon rezerve
  guest gosc gosci misafir konuk
  tourist tourism turyst turist turizm
  election vote votes wybor glos glosow secim oy
  party+political parti partia+polit siyasi+parti
  government minister rzad hukumet bakan
  law ustaw prawo praw kanun yasa hukuk
  court sad+sprawa sadow mahkeme
  crime przestepst zbrodn suc
  police policj polis
  victim ofiar magdur kurban
  injury injured obrazen rann uraz yaralan
  health zdrow saglik
  symptom symptoms objaw belirti semptom
  treatment therapy leczen terapi tedavi
  drug medicine medication lek leki lekow ilac
  vaccine vaccination szczepien szczepion asi
  virus infection case+covid wirus zakazen enfeksiyon
  heart cardio serc kalp
  skin skor cilt deri
  bone kosc kemik
  thickness gruboss grubosc kalinlik
  insulin
  cholesterol kolesterol
  smoker smoking pali+papieros palacz sigara
  alcohol alkohol alkol
  cancer tumor rak nowotwor kanser
  family rodzin aile
  household gospodarst+dom hane
  number+people liczb+osob kisi+sayi
  dependents dependants utrzyman bakmakla
  senior elderly starsz yasli
  foreigner nationality citizenship obywatelst narodow uyruk vatandas milliyet
  religion relig wyznan din
  race ethnicity rasa etniczn irk etnik
  experience doswiadcz deneyim tecrube
  skill skills umiejetn beceri yetenek
  training course szkolen kurs egitim+kurs
  exam test egzamin sprawdz sinav
  lesson lekcj ders
  result results outcome wynik rezultat sonuc
  success sukces powodzen basari
  attempt attempts prob podejsc deneme girisim
  correct right poprawn prawidl dogru
  wrong incorrect bledn niepoprawn yanlis
  choice option opcj wybor secenek secim
  survey ankiet anket
  satisfaction zadowol satysfakc memnuniyet
  complaint skarg reklamacj sikayet
  feedback+note uwag geri+bildirim
  campaign kampan kampanya
  advertising advert reklam
  marketing pazarlama
  lead opportunity szans+sprzed firsat
  segment
  cluster klaster skupien kume
  loyalty lojaln sadakat
  member membership czlon czlonk uye uyelik
  gift prezent podarun hediye
  coupon voucher kupon bon
  machine maszyn makine
  device equipment urzadzen sprzet cihaz ekipman
  sensor czujnik algilayici
  signal sygnal sinyal
  voltage napiec voltaj gerilim
  current+electric natezen+prad akim
  frequency czestotl czestosc frekans siklik
  speed+rotation rpm obrot+min devir
  acceleration przyspiesz ivme
  force sila sily kuvvet
  load+weight obciazen yuk
  capacity pojemnosc zdolnosc kapasite
  efficiency yield wydajnosc sprawnosc verim
  performance osiag wynik performans
  accuracy dokladn dogruluk
  confidence pewnosc ufnosc guven
  probability prawdopodob olasilik ihtimal
  error+rate blad+sredni hata+oran
  threshold prog esik
  limit sinir
  range zakres rozpietosc aralik menzil
  level poziom seviye duzey
  rank ranking position pozycj miejsc sira siralama
  order+sequence sequence kolejnosc sekwencj sira
  difference change roznic zmian fark degisim
  growth increase wzrost buyume artis
  decrease decline spadek azalis dusus
  trend egilim
  index indeks wskaznik endeks
  density gestosc yogunluk
  frequency+count czestosc siklik
  mean+value wartosc+sredni ortalama+deger
  deviation variance odchylen wariancj sapma varyans
  prediction predykc przewidyw tahmin ongoru
  feature variable attribute cecha cechy zmienn ozellik degisken
  training+set zbior+uczac treningow egitim+veri
  sample probk ornek
  group+name nazw+grup grup+adi
  comment+user komentarz yorum
  user+name login nazw+uzytkown kullanici+adi
  first+name imie ad adi isim
  initial starting poczatk baslangic
  final koncow ostateczn nihai son
  previous prior poprzedn wczesniej onceki gecmis
  next following nastepn kolejn sonraki
  current present biezac obecn aktualn guncel mevcut simdiki
  old stary starego eski
  new nowy nowa nowe nowych yeni
  daily dzienn dobow gunluk
  weekly tygodniow haftalik
  monthly miesieczn aylik
  yearly annual annually roczn yillik
  quarterly kwartaln ceyreklik
  morning rano porann sabah
  night nocn noc nocy gece
  evening wieczor aksam
  weekend hafta+sonu
  holiday+day swiet dzien+wolny tatil+gunu resmi+tatil
  waiting oczekiwan+czas czas+oczek bekleme
  target goal+plan cel cele hedef
  reason cause przyczyn powod neden sebep
  purpose przeznacz cel amac
  method way metod sposob yontem metot
  instrument tool narzedz przyrzad arac+gerec alet
  operator
  owner+first pierwsz+wlasciciel ilk+sahip
  used second+hand uzywan ikinci+el kullanilmis
  damaged uszkodz hasarli
  license licence licenc prawo+jazdy ruhsat lisans ehliyet
  registration rejestrac kayit tescil
  plate tablic plaka
  seat seats siedzen miejsc+siedz koltuk
  wheel wheels kolo kola tekerlek jant
  tire tyre opon lastik
  brake hamul fren
  power+car moc+siln beygir motor+guc
  horsepower kon+mech beygir
  drive naped cekis
  body nadwoz kasa
  weight+total waga+calk toplam+agirlik
  monday mon poniedz pazartesi
  tuesday tue wtorek wtork sali
  wednesday wed srod carsamba
  thursday thu czwart persembe
  friday fri piatek piatk cuma
  saturday sat sobot cumartesi
  sunday sun niedziel pazar
  january styczen styczn ocak
  december grudzien grudn aralik+ay
  director rezyser yonetmen
  actor cast aktor obsad oyuncu+kadro
  genre gatunek tur
  album
  song track piosenk utwor sarki parca
  artist singer artyst wykonawc sanatci sarkici
  language+original jezyk+oryg orijinal+dil
  episode odcin bolum
  publisher wydawc yayinci yayinevi
  cited citation citations cytow atif
  coach trener antrenor
  stadium stadion stadyum
  referee sedzia hakem
  season+sport sezon
  home+team gospodarz druzyn+dom ev+sahibi
  away+team gosci druzyn+gosc deplasman
  penalty kar rzut+karn penalti ceza
  minute minutes minut dakika
  second seconds sekund saniye
  time+zone stref+czas saat+dilim zaman+dilim
`;

export const SHORT = `
  lat=latitude
  lon=longitude
  lng=longitude
  id=identifier
  no=number
  num=number
  nr=number
  nb=number
  cnt=count
  qty=quantity
  amt=amount
  avg=average
  pct=percent
  perc=percent
  temp=temperature
  precip=precipitation
  cd=code
  dob=birth date
  desc=description
  addr=address
  tel=phone
  sqft=area square feet
  sqm=area square meters
  yr=year
  mth=month
  dt=date
  ts=time
  min=minimum
  max=maximum
  std=deviation
  med=median
  cat=category
  dept=department
  emp=employee
  cust=customer
  prod=product
  org=organization
  lang=language
  img=image
  pop=population
  gov=government
  hr=hour
  hrs=hours
  mins=minutes
  sec=seconds
  wt=weight
  ht=height
  bmi=body mass index
  gdp=gross domestic product
  pts=points
  ref=reference
  loc=location
  acc=account
  bal=balance
  trans=transaction
  txn=transaction
  src=source
  dst=destination
  dest=destination
  seq=sequence
  idx=index
  val=value
  msg=message
  tz=timezone
  zip=postal code
  is=whether
  has=whether has
  hp=engine power
  ac=air conditioning
  mag=magnitude
  alt=altitude
  hum=humidity
  freq=frequency
  dur=duration
  prev=previous
  curr=current
  diff=difference
  inv=invoice
  addrs=address
  mgr=manager
  tot=total
  cov=coverage
  prob=probability
  pred=prediction
`;
