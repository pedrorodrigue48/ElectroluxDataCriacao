const puppeteer = require("puppeteer")
const axios = require("axios")
const delay = (ms) => new Promise((resolve) => setTimeout(resolve,ms));
let posts = []

class dataCriacao {
    async logando (i=0,arr=[]){
        const browser = await puppeteer.launch({headless: false, protocolTimeout:120000})
        const page = await browser.newPage();
        await page.setViewport({ width:1920, height:1080});
        await page.goto("https://parceiros.electrolux.com.br/")
        await page.waitForSelector("#email")
        await page.click("#email")
        await page.type("#email","elericloud@gmail.com")
        await page.waitForSelector("#password")
        await page.click("#password")
        await page.type("#password","Elux@7197")
        await delay(2000)
        await page.waitForSelector("#next")
        await page.click("#next")

        /// Carrega Sinistros
        posts = arr.length > 0 ? arr : await Data.carregaOS();
        console.log(`Total de sinsitros: ${posts.length}`);

        /// Clicando em Ordens de Serviço
        await page.waitForSelector("body > app-root > app-portal > app-header > app-menu > div > div > div.d-none.d-md-flex.container.align-items-center.nav-container > div.d-flex.flex-grow-1.justify-content-evenly > div:nth-child(3) > a > span")
        await page.click("body > app-root > app-portal > app-header > app-menu > div > div > div.d-none.d-md-flex.container.align-items-center.nav-container > div.d-flex.flex-grow-1.justify-content-evenly > div:nth-child(3) > a > span")

        /// Guardando referência do browser para fechar ao final do loop
        this._browser = browser

        /// Caso não haja posts, encerra
        if (!posts || posts.length === 0){
            console.log("Nenhum registro para processar")
            await browser.close()
            return
        }

        await Data.colar(page, browser, i, posts)
    }

    async colar(page, browser, i, arr){
        let id = arr[i].id
        let sinistro = arr[i].Sinistro
        console.log(`\n---[${i+1}/${arr.length}] Processando sinsitro: ${sinistro} (ID: ${id}) ---`) 
        console.log(id)
        console.log(sinistro)
        
        //// Clicando em filtros
        await page.waitForSelector("#main-content > app-service-order-list > div > div.row.d-flex.no-print > div:nth-child(1) > input")
        await page.click("#main-content > app-service-order-list > div > div.row.d-flex.no-print > div:nth-child(1) > input", { clickCount: 3 });
        await page.type("#main-content > app-service-order-list > div > div.row.d-flex.no-print > div:nth-child(1) > input",sinistro)

        /// Clicando em buscar
        await page.waitForSelector("#main-content > app-service-order-list > div > div.row.mt-3.no-print > div:nth-child(4) > lib-elux-button > button > div:nth-child(2)")
        await page.click("#main-content > app-service-order-list > div > div.row.mt-3.no-print > div:nth-child(4) > lib-elux-button > button > div:nth-child(2)")
        await delay(8000)
        
        /// Caso não exista o sinistro
        let verifica = await page.$$eval("#main-content > app-service-order-list > div > div:nth-child(7) > div:nth-child(2) > div > lib-elux-datatable > div > div.table-row.pt-3.pb-3",(element) => element.map((el) => el.innerText))
        verifica = verifica[0]
        console.log(verifica)
        if (verifica){
            console.log("atendimento não encontrado")
            i++ 
            if (i < arr.length){
                await Data.colar(page, browser, i, arr)
            } else {
                await browser.close()
            }
            return
        }

        /// Capturando a data de criação
        let creationDate = await page.$eval("lib-elux-datatable > div > div.table-row.clickable > div:nth-child(9)", el => el.innerText.trim())
        console.log("Data encontrada:", creationDate)

        /// Formatando a data para AAAA-MM-DD
        let [dia, mes, ano] = creationDate.split("/")
        let formattedDate = `${ano}-${mes}-${dia}`
        console.log("Data formatada:", formattedDate)

        /// Atualizando no banco
        await Data.updateGatilhoSinistros(id, formattedDate)

        /// Indo para o próximo
        i++
        if (i < arr.length){
            await Data.colar(page, browser, i, arr)
        } else {
            await browser.close()
        }
    }

    async carregaOS() {
        try {
            const response = await axios.post(
                "https://gsplanaltec.com/consultaBot/",
                {
                    sqlQuery: `SELECT IZ.Sinistro, IZ.id
                        FROM importados_zurich IZ
                        LEFT JOIN parametros_iz P ON P.idos = IZ.id
                        WHERE P.data_sinistro_electrolux IS NULL
                        AND dataInclusao >= DATE_SUB(CURDATE(), INTERVAL 2 MONTH)
                        AND IZ.id_emp = 101 
                        GROUP BY IZ.id;`
                },
                {
                    headers: {
                        "Content-Type": "application/json; charset=UTF-8",
                    },
                }
            );
            return response.data;
        } catch (error) {
            console.error('❌ Erro ao carregar OS:', error.message);
            throw error;
        }
    }

    async updateGatilhoSinistros(id, creationDate) {
        try {
            const response = await axios.post(
                "https://gsplanaltec.com/consultaBot/",
                {
                    sqlQuery: `UPDATE parametros_iz SET data_sinistro_electrolux = "${creationDate}" WHERE idos IN (${id})`
                },
                {
                    headers: {
                        "Content-Type": "application/json; charset=UTF-8",
                    },
                }
            )
            console.log("Atualização realizada:", response.data)
        } catch (error) {
            console.error("Erro ao atualizar gatilho:", error.message)
        }
    }
}

const Data = new dataCriacao()
Data.logando()