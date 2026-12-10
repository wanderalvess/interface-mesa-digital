"""Acrescenta à Ajuda offline os guias dos recursos novos e regenera dados-fallback.js.

O fallback (usado ao abrir a Ajuda direto do arquivo, sem servidor) é sempre reescrito a partir dos
JSON, então os dois não divergem. Pode rodar de novo à vontade: não repete entradas.
Uso (na raiz do projeto):  painel/.venv/Scripts/python.exe painel/scripts/atualizar_ajuda.py
"""
import json
from pathlib import Path

PASTA = Path(__file__).resolve().parents[1] / "web" / "ajuda" / "conteudo"
SECOES = ["inicio", "mesa", "rede", "problemas", "guia", "glossario", "passos"]


def ler(nome):
    return json.loads((PASTA / f"{nome}.json").read_text(encoding="utf-8"))


def gravar(nome, dados):
    (PASTA / f"{nome}.json").write_text(json.dumps(dados, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


def acrescentar(lista, novos, chave="id"):
    existentes = {x[chave] for x in lista}
    for n in novos:
        if n[chave] not in existentes:
            lista.append(n)


ENTRADAS_GUIA = [
    {
        "id": "presets-canal",
        "cat": "eq",
        "nome": "Presets do canal (EQ, gate e compressor prontos)",
        "o_que_e": "Ajustes prontos para um tipo de som (voz masculina, pregação, violão, bumbo…). Um preset troca o EQ de 5 bandas, o gate e o compressor do canal de uma vez.",
        "serve": "Ter um bom ponto de partida em poucos toques, em vez de ajustar banda por banda. Depois você afina ouvindo.",
        "faixa": "O EQ muda até ±12 dB por banda; os presets de fábrica usam no máximo ±5 dB. Há 13 presets de fábrica e você pode salvar os seus (até 200).",
        "cuidado": "Aplicar pede confirmação e depois oferece Desfazer, que volta o canal exatamente ao que era. Um preset NUNCA muda volume, ganho, pan, mute, 48 V nem envios. O corta-graves (HPF) o painel não consegue mudar: o preset só sugere o valor, e você ajusta na mesa. Se o painel ainda não leu o EQ e a dinâmica do canal, não há como desfazer.",
        "painel": "O painel controla",
        "tela": "Tela do canal, cartão Presets (só para quem pode mexer em EQ e dinâmica)",
        "busca": "preset presets voz pregacao violao bumbo caixa eq gate compressor salvar exportar importar desfazer",
    },
    {
        "id": "monitor-pessoal",
        "cat": "acesso",
        "nome": "Músicos no celular (o músico ajusta o próprio retorno)",
        "o_que_e": "Cada músico abre o painel no celular e controla só o próprio retorno (o AUX dele), sem precisar de conta nem de ajuda para ouvir mais de si.",
        "serve": "O operador fica livre no Mixer enquanto cada músico acerta a própria mix. O músico não consegue mexer nos outros retornos nem no som da igreja.",
        "faixa": "O código tem 4 números e troca quando o operador quiser. Um pedido sem resposta vale 5 minutos; o acesso aprovado vale 12 horas. Cada aparelho tem 5 tentativas de código por minuto.",
        "cuidado": "Quem aprova é o operador (ou o administrador): ele escolhe o AUX do músico e pode encerrar o acesso a qualquer hora, e o celular do músico sai na hora. Dois músicos no mesmo AUX mexem na mesma mix (o painel avisa). Se o painel for reiniciado, os músicos precisam pedir de novo.",
        "painel": "O painel controla",
        "tela": "Retornos, botão Músicos no celular (operador); tela de entrada, Sou músico (músico)",
        "busca": "musicos no celular monitor pessoal musico retorno fone aux codigo aprovar pedir acesso celular in-ear",
    },
    {
        "id": "procurar-mesa",
        "cat": "sistema",
        "nome": "Procurar a mesa na rede (sem digitar o endereço)",
        "o_que_e": "Um botão que acha a mesa sozinho na rede da igreja e permite usá-la com um toque, sem saber o endereço dela.",
        "serve": "Quando a rede mudou ou ninguém lembra o endereço da mesa (cabo de rede 192.168.1.1; Wi-Fi da própria mesa 172.14.45.1).",
        "faixa": "A busca leva de 3 a 20 segundos e só olha a rede local deste computador.",
        "cuidado": "Só o Administrador usa. A busca não atrapalha quem já está usando a mesa e não troca nada sozinha: você escolhe. \"Mesa AXIOS24S confirmada\" é segura de usar; \"não deu para confirmar\" só preenche o endereço para você conferir. Se não achar, veja se a mesa está ligada, se o cabo está no lugar ou se este computador está no Wi-Fi AXIOS24S.",
        "painel": "O painel controla",
        "tela": "Sistema > Conectar à mesa > Procurar a mesa na rede",
        "busca": "procurar mesa rede achar ip endereco conectar descoberta automatica wifi cabo",
    },
    {
        "id": "faixas-de-aviso",
        "cat": "sistema",
        "nome": "Faixas de aviso no topo (sem conexão, mesa fora, lendo a mesa)",
        "o_que_e": "Mensagens no alto da tela que dizem por que os controles estão travados: o celular perdeu o painel, o painel perdeu a mesa, ou a mesa ainda está sendo lida.",
        "serve": "Evitar mexer num fader achando que está mandando para a mesa quando o comando não vai chegar.",
        "faixa": "\"Sem conexão com o painel\": o aparelho perdeu o Wi-Fi ou o computador do painel desligou; ele tenta de novo sozinho e há o botão Tentar agora. \"A mesa não está respondendo\": o painel está no ar, mas a mesa não.",
        "cuidado": "Com a faixa vermelha os controles ficam travados de propósito. Se você tocar assim mesmo, aparece o aviso \"o comando não foi enviado\". Se a sessão acabou, o painel volta para a tela de entrada.",
        "painel": "O painel só mostra (leitura)",
        "tela": "Topo de qualquer tela",
        "busca": "sem conexao painel mesa fora lendo faixa aviso travado tentar agora wifi caiu",
    },
]

PROBLEMAS = [
    {
        "id": "sem-conexao-painel",
        "titulo": "Apareceu \"Sem conexão com o painel\"",
        "aberto_padrao": False,
        "passos": [
            "O celular ou tablet perdeu o painel: confira se ele continua no Wi-Fi da igreja e se o computador do painel está ligado.",
            "Os controles ficam travados de propósito até voltar. O painel tenta de novo sozinho; ou toque em Tentar agora.",
            "Se o painel foi reiniciado, você pode precisar entrar de novo. Músicos que entraram pelo celular (Sou músico) precisam pedir acesso de novo.",
        ],
    },
    {
        "id": "musico-nao-entra",
        "titulo": "O músico não consegue entrar no retorno dele",
        "aberto_padrao": False,
        "passos": [
            "Confira o código: ele aparece na tela Retornos do operador (4 números) e pode ter sido trocado. Depois de 5 erros seguidos, o aparelho espera 1 minuto.",
            "Depois de pedir, o operador precisa aprovar e escolher o AUX. O pedido vale 5 minutos; passou disso, é só pedir de novo.",
            "Se o músico foi tirado sem querer, o operador aprova de novo pelo mesmo caminho.",
        ],
    },
    {
        "id": "preset-nao-aparece",
        "titulo": "Não aparece o cartão de Presets ou não dá para aplicar",
        "aberto_padrao": False,
        "passos": [
            "Só quem pode mexer em EQ e em dinâmica no canal vê os presets. Voluntário, Músico e Leitura não veem.",
            "Se o botão Aplicar está apagado, a mesa ainda está sendo lida: espere a faixa \"Lendo a mesa…\" sumir.",
            "Aplicou e não gostou? Toque em Desfazer logo em seguida. Depois de sair da tela, o Desfazer some.",
        ],
    },
    {
        "id": "nao-acha-a-mesa",
        "titulo": "\"Procurar a mesa na rede\" não achou a mesa",
        "aberto_padrao": False,
        "passos": [
            "Confira se a mesa está ligada e se o cabo de rede está firme nas duas pontas (ou se este computador está no Wi-Fi AXIOS24S).",
            "Feche o app original da mesa em todos os aparelhos e tente de novo: a mesa aceita só um controle por vez.",
            "Se ainda não achar, digite o endereço à mão: cabo de rede 192.168.1.1 ou Wi-Fi da própria mesa 172.14.45.1.",
        ],
    },
]

TAREFAS = [
    {
        "id": "pedir-retorno-musico",
        "titulo": "Músico: pedir acesso ao meu retorno",
        "intro": "Você quer ajustar o seu retorno pelo celular, sem pedir para o operador mexer.",
        "passos": [
            "Abra o painel no celular (mesmo Wi-Fi da igreja) e toque em \"Sou músico: pedir acesso ao meu retorno\".",
            "Digite o seu nome e o código de 4 números que está na tela do operador.",
            "Toque em Pedir acesso e espere. O operador aprova e escolhe o seu AUX.",
            "Quando aprovar, a tela abre sozinha no Meu retorno: suba ou desça só os canais que você precisa ouvir.",
        ],
        "aviso": "Você só mexe no seu retorno, nunca no som das caixas da igreja.",
    },
    {
        "id": "aprovar-musico",
        "titulo": "Operador: aprovar o retorno de um músico",
        "intro": "Um músico pediu acesso ao retorno pelo celular dele.",
        "passos": [
            "Passe o código de 4 números (tela Retornos, botão Músicos no celular) para o músico.",
            "Quando ele pedir, aparece o aviso \"1 músico pedindo acesso ao retorno\" no alto da tela. Toque em Ver pedidos.",
            "Escolha o AUX dele (o painel sugere o primeiro livre) e toque em Aprovar.",
            "Para tirar o acesso depois, use Encerrar acesso ao lado do nome dele.",
        ],
        "aviso": "Dois músicos no mesmo AUX mexem na mesma mix. O painel avisa quando isso acontece.",
    },
    {
        "id": "aplicar-preset",
        "titulo": "Aplicar um preset num canal",
        "intro": "Você quer um bom ponto de partida para um microfone ou instrumento.",
        "passos": [
            "Abra o canal (toque no nome dele no Mixer) e vá ao cartão Presets.",
            "Escolha o preset da lista (por exemplo, Voz masculina ou Violão) e leia o resumo do que ele muda.",
            "Toque em Aplicar no canal e confirme.",
            "Não gostou? Toque em Desfazer logo em seguida. Se gostou, afine ouvindo.",
        ],
        "aviso": "O preset não mexe no volume, no ganho nem no 48 V. O corta-graves o painel só sugere: ajuste na mesa.",
    },
]


def fallback():
    partes = [
        "/**\n * Dados de fallback para permitir funcionamento direto via protocolo file:// no navegador.\n"
        " * Espelha fielmente o conteúdo dos arquivos JSON em painel/web/ajuda/conteudo/.\n"
        " * GERADO por painel/scripts/atualizar_ajuda.py: não edite à mão.\n */\n"
        "window.DADOS_AJUDA = window.DADOS_AJUDA || {};\n"
    ]
    for nome in SECOES:
        partes.append(f"\nwindow.DADOS_AJUDA.{nome} = {json.dumps(ler(nome), ensure_ascii=False, indent=2)};\n")
    return "".join(partes)


def main():
    guia = ler("guia")
    acrescentar(guia["entradas"], ENTRADAS_GUIA)
    gravar("guia", guia)
    problemas = ler("problemas")
    acrescentar(problemas["perguntas"], PROBLEMAS)
    gravar("problemas", problemas)
    passos = ler("passos")
    acrescentar(passos["tarefas"], TAREFAS)
    gravar("passos", passos)
    (PASTA / "dados-fallback.js").write_text(fallback(), encoding="utf-8", newline="\n")
    print(f"guia: {len(guia['entradas'])} entradas | problemas: {len(problemas['perguntas'])} | tarefas: {len(passos['tarefas'])}")


if __name__ == "__main__":
    main()
