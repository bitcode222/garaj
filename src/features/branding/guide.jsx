import { X } from "lucide-react";

// Chapters and articles also supply the guide's contents and search index.
export function Guide() {
	return (
		<>
			<dialog id="menu" aria-label="Cuprinsul ghidului">
				<button type="button" className="dismiss" aria-label="Închide cuprinsul" data-close-menu=""><X /></button>
				<a className="brand" href="#introducere"><span className="tile" data-logo="mark black"></span><span><b>NC Motors</b><small>Ghid de brand</small></span></a>
				<label className="search">
					<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>
					<input id="find" type="search" placeholder="Caută în ghid" autoComplete="off" spellCheck="false" role="combobox" aria-label="Caută în ghid" aria-expanded="false" aria-controls="found" aria-autocomplete="list" />
					<kbd>/</kbd>
				</label>
				<div className="list">
					<nav id="chapters" aria-label="Cuprins"></nav>
					<div id="found" role="listbox" aria-label="Rezultate" hidden></div>
				</div>
				<footer>
					<span>Versiunea <span data-version=""></span></span>
					<button type="button" className="kit" data-kit="">Brand kit <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/></svg></button>
				</footer>
			</dialog>

			<div id="continut">
				<section id="introducere" data-title="Introducere">
					<article id="bun-venit" className="hero" data-name="Bun venit">
						<div className="field" data-field=""></div>
						<div className="top"><span>Ghid de brand</span><span>NC MOTORS SRL · Sibiu</span></div>
						<div className="mark" data-hero=""></div>
						<div className="say">
							<h2>O cheie deschide mașina.<br />Cealaltă o repară.</h2>
							<div>
								<p>Aici sunt logo-ul, culorile, literele și formele NC Motors. Alegi, copiezi sau descarci.</p>
								<p className="row"><a className="go" href="#logo-principal">Vezi logo-ul</a><button type="button" className="go line" data-spin="">Strânge piulița</button></p>
							</div>
						</div>
					</article>
				</section>

				<section id="fundament" data-title="Fundament">
					<article id="ideea">
						<header><h2>Ideea</h2><p>În română, „cheie” înseamnă și cheia clientului, și cheia mecanicului. Pe asta stă tot brandul: noi avem scula, tu ai controlul. Trage de piuliță.</p></header>
						<div data-w="keys"></div>
					</article>
					<article id="cum-suntem">
						<header><h2>Cum suntem</h2><p>Trei cuvinte pe care le verificăm la fiecare text, poză și afiș.</p></header>
						<div className="three">
							<div className="card trait"><h3>Preciși</h3><p>Spunem ce, cât și când. Prețul și ora stau la vedere.</p><small>Nu scriem „cât mai curând posibil”.</small></div>
							<div className="card trait"><h3>Siguri pe noi</h3><p>Propoziții scurte, logo mare, o singură idee odată.</p><small>Nu ne lăudăm și nu strigăm cu semne de exclamare.</small></div>
							<div className="card trait"><h3>Prietenoși</h3><p>Scriem cum vorbim la recepție, cu omul din fața noastră.</p><small>Nu facem glume pe seama mașinii lui.</small></div>
						</div>
					</article>
					<article id="cum-vorbim">
						<header><h2>Cum vorbim</h2><p>Spunem ce am găsit, cât costă și când e gata. Alege o situație și copiază mesajul.</p></header>
						<div className="card voice" data-w="voice"></div>
					</article>
				</section>

				<section id="logo" data-title="Logo">
					<article id="logo-principal">
						<header><h2>Logo principal</h2><p>Portocaliu pe hârtie și pe negru, piersică pe portocaliu. MOTORS e negru pe deschis, alb pe negru și pe portocaliu. Nu are niciodată margine. Butoanele urmează varianta aleasă.</p></header>
						<div className="card viewer" data-w="viewer"></div>
					</article>
					<article id="ce-inseamna">
						<header><h2>Ce înseamnă</h2><p>Fiecare parte a semnului face ceva. Alege una și se aprinde.</p></header>
						<div className="wide" data-w="means"></div>
					</article>
					<article id="spatiu-si-marime">
						<header><h2>Spațiu liber și mărime</h2><p>X este deschiderea cheii. Lasă cel puțin un X liber de jur împrejur, fără text, margini sau alte sigle. Mută eticheta și vezi unde e prea aproape.</p></header>
						<div className="two"><div className="card" data-w="space"></div><div className="card" data-w="size"></div></div>
					</article>
					<article id="fisiere-logo">
						<header><h2>Fișiere logo</h2><p>SVG pentru tipar, web și gravură. PNG transparent, de 3000 px, pentru documente și rețele sociale.</p></header>
						<div data-w="files"></div>
					</article>
					<article id="asa-nu">
						<header><h2>Așa nu</h2><p>Opt greșeli care strică semnul. Apasă pe una ca s-o repari.</p></header>
						<div className="four" data-w="wrong"></div>
					</article>
				</section>

				<section id="tipografie" data-title="Tipografie">
					<article id="manrope">
						<header><h2>Manrope</h2><p>O singură familie pentru titluri, butoane și text. Scrie direct în câmp.</p></header>
						<div className="card tester" data-w="tester"></div>
					</article>
					<article id="ierarhie">
						<header><h2>Ierarhie</h2><p>Titluri 800, butoane 700, text 500. Apasă pe un rând ca să-i copiezi stilul.</p></header>
						<div className="card" data-w="styles"></div>
					</article>
					<article id="cifre-si-date">
						<header><h2>Cifre și date</h2><p>Plex Mono e pentru ce se citește cifră cu cifră: numere de înmatriculare, kilometri, ore, serii. Completează eticheta de revizie și descarc-o.</p></header>
						<div className="wide" data-w="sticker"></div>
					</article>
					<article id="diacritice">
						<header><h2>Diacritice</h2><p>Ș și ț se scriu cu virgulă dedesubt, nu cu sedilă, iar ghilimelele sunt „așa”. Lipește un text și îl verificăm.</p></header>
						<div className="card" data-w="letters"></div>
					</article>
				</section>

				<section id="culoare" data-title="Culoare">
					<article id="paleta">
						<header><h2>Paleta</h2><p>Portocaliul e al nostru, asfaltul îl ține. Alege formatul, apoi apasă pe o culoare ca s-o copiezi.</p></header>
						<div data-w="palette"></div>
					</article>
					<article id="proportii">
						<header><h2>Proporții</h2><p>O sută de piulițe, câte una pentru fiecare procent dintr-o pagină obișnuită. Alege o culoare.</p></header>
						<div className="card" data-w="shares"></div>
					</article>
					<article id="contrast">
						<header><h2>Contrast</h2><p>Pe hârtie, portocaliul are doar 2,9 : 1, prea puțin pentru text. Alege două culori și vezi dacă merg împreună.</p></header>
						<div className="wide" data-w="contrast"></div>
					</article>
					<article id="la-tipar">
						<header><h2>La tipar</h2><p>În patru culori, portocaliul își pierde din tărie. Trage de piuliță: în stânga e ecranul, în dreapta hârtia, aproximativ. Cere o probă pe hârtia finală, iar pentru firmă și haine alege o culoare spot.</p></header>
						<div data-w="print"></div>
					</article>
				</section>

				<section id="deschiderea" data-title="Deschiderea">
					<article id="forma">
						<header><h2>Forma</h2><p>Golul din C ține o piuliță. Jumătate din ea, mărită, e forma noastră: decupează poze, separă culori, arată direcția.</p></header>
						<div className="wide" data-w="shape"></div>
					</article>
					<article id="modele">
						<header><h2>Modele</h2><p>Piulițe, linii sau raster, toate din aceeași formă. Alege, amestecă și descarcă.</p></header>
						<div className="card" data-w="patterns"></div>
					</article>
					<article id="pictograme">
						<header><h2>Pictograme</h2><p>24 px, linie de 1,75 px, capete rotunde, o singură culoare. Apasă pe una ca s-o copiezi.</p></header>
						<div className="icons" data-w="icons"></div>
					</article>
					<article id="decupaj-foto">
						<header><h2>Decupaj foto</h2><p>Alege o poză sau pune una de-a ta, trage-o până stă bine și descarc-o.</p></header>
						<div className="card" data-w="cutout"></div>
					</article>
				</section>

				<section id="imagini" data-title="Imagini">
					<article id="ce-fotografiem">
						<header><h2>Ce fotografiem</h2><p>Omul, mâinile, obiectul. O poză arată un singur lucru.</p></header>
						<div className="three" data-w="subjects"></div>
					</article>
					<article id="real-nu-perfect">
						<header><h2>Real, nu perfect</h2><p>Lumină de atelier, urme de ulei, margini tăiate. Fără zâmbete de catalog. Vezi aceeași poză în cele trei feluri în care o folosim.</p></header>
						<div className="card" data-w="looks"></div>
					</article>
				</section>

				<section id="aplicatii" data-title="Aplicații">
					<article id="programari-online">
						<header>
							<h2>Programări online</h2>
							<p>„Tu alegi ora. Noi facem revizia.” Descarcă afișul vertical sau bannerul orizontal, în format JPG pentru web sau PNG la rezoluție dublă.</p>
						</header>
						<div data-photos="revizie-mini programari-online"></div>
					</article>
					<article id="pe-hartie">
						<header><h2>Pe hârtie</h2><p>Negru sau portocaliu plin, logo o singură dată, datele în Plex Mono.</p></header>
						<div data-photos="carti-de-vizita factura, carte-in-mana card-client"></div>
					</article>
					<article id="in-atelier">
						<header><h2>În atelier</h2><p>Logo mare pe perete, mic pe scule. Pe haine, broderie plină, fără contur.</p></header>
						<div data-photos="atelier, jacheta schimb-de-ulei, anvelope dulap-de-scule, filtru-de-ulei receptie"></div>
					</article>
					<article id="pe-strada">
						<header><h2>Pe stradă</h2><p>Se vede de peste drum: un logo mare și puține cuvinte.</p></header>
						<div data-photos="duba, intrare fatada, noaptea afis-sibiu, suport-de-numar placute"></div>
					</article>
					<article id="obiecte">
						<header><h2>Obiecte</h2><p>Ce pleacă acasă cu clientul, de la breloc la cutia cu piesele vechi.</p></header>
						<div data-photos="breloc cutii, piese-vechi pungi, gata-de-plecare sacosa, cheie-auto butoi, bareta aplicatia"></div>
					</article>
					<article id="fa-un-afis">
						<header><h2>Fă un afiș</h2><p>Un titlu, semnul tăiat la margine și datele sus. Scrie textul, alege formatul și descarcă.</p></header>
						<div className="wide" data-w="poster"></div>
					</article>
					<article id="miscare">
						<header><h2>Mișcare</h2><p>N-ul se scrie, puntea leagă, C-ul prinde piulița și o strânge. O singură dată, la început sau la final de film.</p></header>
						<div className="card" data-w="motion"></div>
					</article>
				</section>

				<section id="descarcari" data-title="Descărcări">
					<article id="kit-de-brand">
						<header><h2>Kit de brand</h2><p>Tot ce folosești des, într-un singur fișier. Se face pe loc, cu logo-ul ales în ghid.</p></header>
						<div className="wide" data-w="kit"></div>
					</article>
				</section>

				<footer className="end"><span className="tile" data-logo="horizontal paper"></span><p>Fotografiile din campania „Programări online” sunt generate cu AI. Celelalte imagini sunt machete realizate cu fotografii de stoc și obiecte 3D. Numele, telefoanele și prețurile din machete sunt inventate.</p><details><summary>Autori și licențe</summary><div data-credits=""></div></details></footer>
			</div>

			<dialog id="big" aria-label="Poză mărită"></dialog>
			<dialog id="paste" aria-labelledby="paste-title">
				<form method="dialog">
					<h2 id="paste-title">Logo din NC logo studio</h2>
					<p>În studio apasă „Copy settings”, apoi lipește aici. Tot ghidul se redesenează cu el.</p>
					<textarea rows="6" placeholder="NC logo settings (v7): {…}" aria-label="Setările copiate din studio" spellCheck="false"></textarea>
					<p className="bad" role="alert"></p>
					<div className="row"><button type="submit" className="go" value="use">Folosește-l</button><button type="submit" className="go line" value="">Renunță</button></div>
				</form>
			</dialog>
			<div id="toast" role="status"></div>
			<svg className="defs" aria-hidden="true"><filter id="duotone" colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values=".2126 .7152 .0722 0 0 .2126 .7152 .0722 0 0 .2126 .7152 .0722 0 0 0 0 0 1 0"/><feComponentTransfer><feFuncR type="table" tableValues=".07 .55 1 1"/><feFuncG type="table" tableValues=".07 .16 .4 .86"/><feFuncB type="table" tableValues=".08 .02 .09 .74"/></feComponentTransfer></filter></svg>
		</>
	);
}
