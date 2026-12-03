import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react'
import './App.css'
import { supabase } from './lib/supabase'
type TipoEntrada = 'veiculo' | 'peca'
type TipoPeca =
  | 'bomba'
  | 'bico'
  | 'turbina'
  | 'outro'
type TelaPrincipal =
  | 'entrada'
  | 'nova_os'
  | 'ordens'
  | 'comissoes'
type VeiculoEncontrado = {
  id: string
  placa: string | null
  modelo: string | null
  frota: string | null
  cliente_nome: string | null
  telefone: string | null
}
type FuncionarioLocal = {
  id: string
  nome: string
  codigo_acesso: string
  empresa_id: string | null
  usa_comissao: boolean
  pode_dar_entrada: boolean
  pode_criar_os: boolean
  pode_gerenciar_os: boolean
}
type DadosSalvos = {
  tipoEntrada: TipoEntrada
  placa: string
  modelo: string
  frota: string
  tiposPeca: TipoPeca[]
  descricaoPeca: string
  cliente: string
  telefone: string
  observacao: string
  foto1Base64: string | null
  foto1Nome: string | null
  foto1Tipo: string | null
  foto2Base64: string | null
  foto2Nome: string | null
  foto2Tipo: string | null
}
type OrdemServicoPWA = {
  id: string
  empresa_id: string
  entrada_id: string | null
  responsavel_id: string | null
  criado_por_id?: string | null
  responsavel_nome?: string | null
  criador_nome?: string | null
  numero: number | null
  titulo: string
  cliente_nome: string | null
  telefone?: string | null
  placa?: string | null
  modelo?: string | null
  ano?: number | null
  tipo_os?: string | null
  descricao: string | null
  status: string
  prioridade: string
  data_entrada: string
  data_inicio: string | null
  data_conclusao: string | null
  competencia_comissao: string | null
  observacoes: string | null
  percentual_comissao: number | null
  percentual_desconto?: number | null
  valor_desconto?: number | null
  valor_servicos: number | null
  valor_pecas: number | null
  valor_total: number | null
  valor_comissao: number | null
  updated_at: string
}
type EntradaOS = {
  id: string
  empresa_id: string
  placa: string | null
  ano: number | null
  modelo: string | null
  cliente_nome: string | null
  telefone: string | null
  observacao: string | null
  frota: string | null
  criado_em: string | null
  tipo_entrada: string | null
  tipo_peca: string | null
  descricao_peca: string | null
  foto_url: string | null
  foto_url_2: string | null
}
type LinhaServico = {
  id: string
  descricao: string
  quantidade: string
  valor: string
}
type TarefaExistente = {
  id: string
  ordem_servico_id: string
  responsavel_id: string | null
  titulo: string | null
  descricao: string | null
  quantidade: number | null
  valor_unitario: number | null
  valor_total: number | null
  ordem: number | null
  tipo: 'servico' | 'peca' | null
}
const STORAGE_KEY =
  'mastertec_entrada_em_andamento'
const FUNCIONARIO_STORAGE_KEY =
  'mastertec_funcionario'

// Somente os três técnicos com comissão usam senha individual no Supabase Auth.
const CODIGOS_COM_SENHA: Record<string, string> = {
  '004': 'mar.004@dieselcenter.local',
  '005': 'neguinho.005@dieselcenter.local',
  '008': 'rodrigo.008@dieselcenter.local',
  '009': 'talisson.009@dieselcenter.local',
}
function criarLinhaServico(): LinhaServico {
  return {
    id: '',
    descricao: '',
    quantidade: '1',
    valor: '',
  }
}
const SERVICOS_BASE_SUGESTAO = [
  'Diagnóstico',
  'Reparar e regular bomba',
  'Reparar e regular bico',
  'Reparar e regular unidade',
  'Remoção e instalação de bomba',
  'Remoção e instalação de bico',
  'Remoção e instalação de unidade',
]
const SERVICOS_MEMORIA_STORAGE_KEY =
  'mastertec_servicos_memoria'
function normalizarTextoBusca(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim()
}
function converterNumero(valor: string) {
  if (!valor) {
    return 0
  }
  let texto = valor
    .trim()
    .replace(/\s/g, '')
    .replace(/R\$/gi, '')
  if (texto.includes(',')) {
    texto = texto.replace(/\./g, '')
    texto = texto.replace(',', '.')
  }
  const numero = Number(texto)
  return Number.isFinite(numero)
    ? numero
    : 0
}
function formatarMoedaNumero(valor: number) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(valor)
}
function statusOSFechada(
  status: string | null | undefined,
) {
  // 'servico_finalizado' significa que o funcionário enviou o serviço
  // para o painel. A O.S. continua editável até o responsável do painel
  // realmente encerrá-la.
  return (
    status === 'concluida' ||
    status === 'encerrada' ||
    status === 'cancelada'
  )
}
function statusEntraNaComissao(
  status: string | null | undefined,
) {
  return status === 'concluida' || status === 'encerrada'
}
function obterMesAtualCuiaba() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Cuiaba',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date())
}
function obterMesDaDataCuiaba(
  data: string | null | undefined,
) {
  if (!data) return ''
  const date = new Date(data)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Cuiaba',
    year: 'numeric',
    month: '2-digit',
  }).format(date)
}
async function buscarPermissoesPWA(codigo: string): Promise<{ pode_dar_entrada: boolean; pode_criar_os: boolean }> {
  const { data, error } = await supabase.rpc(
    'buscar_permissoes_pwa_por_codigo',
    { p_codigo: codigo },
  )
  if (error) throw error
  const permissao = Array.isArray(data) ? data[0] : null
  if (!permissao) throw new Error('Funcionário sem permissões ativas no PWA.')
  return {
    pode_dar_entrada: Boolean(permissao.pode_dar_entrada),
    pode_criar_os: Boolean(permissao.pode_criar_os),
  }
}

async function verificarPermissaoGerenciarOSAtual(): Promise<boolean> {
  const { data, error } = await supabase.rpc('pode_gerenciar_os_atual')
  if (error) throw error
  return data === true
}

function App() {
  const [
    funcionario,
    setFuncionario,
  ] = useState<FuncionarioLocal | null>(null)
  const [
    codigoFuncionario,
    setCodigoFuncionario,
  ] = useState('')
  const [
    senhaFuncionario,
    setSenhaFuncionario,
  ] = useState('')
  const [
    buscandoFuncionario,
    setBuscandoFuncionario,
  ] = useState(false)
  const [
    verificandoSessao,
    setVerificandoSessao,
  ] = useState(true)
  const [
    erroFuncionario,
    setErroFuncionario,
  ] = useState('')
  const [
    telaPrincipal,
    setTelaPrincipal,
  ] = useState<TelaPrincipal>('entrada')
  const [
    minhasOrdens,
    setMinhasOrdens,
  ] = useState<OrdemServicoPWA[]>([])
  const [
    carregandoOrdens,
    setCarregandoOrdens,
  ] = useState(false)
  const [
    erroOrdens,
    setErroOrdens,
  ] = useState('')
  const [
    mesComissao,
    setMesComissao,
  ] = useState(obterMesAtualCuiaba())
  const [
    mesOS,
    setMesOS,
  ] = useState(obterMesAtualCuiaba())
  const [
    ordemAberta,
    setOrdemAberta,
  ] = useState<OrdemServicoPWA | null>(null)
  const [
    modoEdicaoGerencialOS,
    setModoEdicaoGerencialOS,
  ] = useState(false)
  const [
    entradaDaOrdem,
    setEntradaDaOrdem,
  ] = useState<EntradaOS | null>(null)
  const [
    carregandoDetalhesOS,
    setCarregandoDetalhesOS,
  ] = useState(false)
  const [
    linhasServico,
    setLinhasServico,
  ] = useState<LinhaServico[]>([
    criarLinhaServico(),
  ])
  const [
    linhasPecas,
    setLinhasPecas,
  ] = useState<LinhaServico[]>([])
  const [
    finalizandoOS,
    setFinalizandoOS,
  ] = useState(false)
  const [
    tarefasOriginais,
    setTarefasOriginais,
  ] = useState<TarefaExistente[]>([])
  const [
    servicosMemoria,
    setServicosMemoria,
  ] = useState<string[]>([])
  const [
    indiceServicoComSugestao,
    setIndiceServicoComSugestao,
  ] = useState<number | null>(null)
  const cameraInput1Ref =
    useRef<HTMLInputElement>(null)
  const cameraInput2Ref =
    useRef<HTMLInputElement>(null)
  const galleryInput1Ref =
    useRef<HTMLInputElement>(null)
  const galleryInput2Ref =
    useRef<HTMLInputElement>(null)
  const [
    tipoEntrada,
    setTipoEntrada,
  ] = useState<TipoEntrada>('veiculo')
  const [
    foto1,
    setFoto1,
  ] = useState<string | null>(null)
  const [
    arquivoFoto1,
    setArquivoFoto1,
  ] = useState<File | null>(null)
  const [
    foto2,
    setFoto2,
  ] = useState<string | null>(null)
  const [
    arquivoFoto2,
    setArquivoFoto2,
  ] = useState<File | null>(null)
  const [
    placa,
    setPlaca,
  ] = useState('')
  const [
    modelo,
    setModelo,
  ] = useState('')
  const [
    frota,
    setFrota,
  ] = useState('')
  const [
    tiposPeca,
    setTiposPeca,
  ] = useState<TipoPeca[]>([])
  const [
    descricaoPeca,
    setDescricaoPeca,
  ] = useState('')
  const [
    cliente,
    setCliente,
  ] = useState('')
  const [
    telefone,
    setTelefone,
  ] = useState('')
  const [
    observacao,
    setObservacao,
  ] = useState('')
  const [
    enviando,
    setEnviando,
  ] = useState(false)
  const [
    consultandoPlaca,
    setConsultandoPlaca,
  ] = useState(false)
  const [
    veiculoEncontrado,
    setVeiculoEncontrado,
  ] = useState<VeiculoEncontrado | null>(null)
  const [
    mostrarVeiculoEncontrado,
    setMostrarVeiculoEncontrado,
  ] = useState(false)
  const ultimaPlacaConsultada = useRef('')
  const restauracaoConcluida = useRef(false)
  const finalizacaoEmAndamento = useRef(false)
  const [tipoNovaOS, setTipoNovaOS] = useState<TipoEntrada>('veiculo')
  const [novaOSCliente, setNovaOSCliente] = useState('')
  const [novaOSTelefone, setNovaOSTelefone] = useState('')
  const [novaOSPlaca, setNovaOSPlaca] = useState('')
  const [novaOSModelo, setNovaOSModelo] = useState('')
  const [novaOSAno, setNovaOSAno] = useState('')
  const [novaOSTipoPeca, setNovaOSTipoPeca] = useState<TipoPeca | ''>('')
  const [novaOSDescricaoPeca, setNovaOSDescricaoPeca] = useState('')
  const [novaOSDescricaoServico, setNovaOSDescricaoServico] = useState('')
  const [novaOSObservacoes, setNovaOSObservacoes] = useState('')
  const [criandoOSDireta, setCriandoOSDireta] = useState(false)
  const [novaOSLinhasServico, setNovaOSLinhasServico] = useState<LinhaServico[]>([criarLinhaServico()])
  const [novaOSLinhasPecas, setNovaOSLinhasPecas] = useState<LinhaServico[]>([criarLinhaServico()])
  const [filtroGerencialOS, setFiltroGerencialOS] = useState<'todas' | 'criadas' | 'tecnico' | 'sem_tecnico'>('todas')
  const [tecnicosFiltroOS, setTecnicosFiltroOS] = useState<Array<{ id: string; nome: string }>>([])
  const [tecnicoSelecionadoOS, setTecnicoSelecionadoOS] = useState('')
  const [percentualDescontoGerente, setPercentualDescontoGerente] = useState('0')
  useEffect(() => {
    let ativo = true

    async function restaurarFuncionario() {
      try {
        const {
          data: { session },
          error: erroSessao,
        } = await supabase.auth.getSession()

        if (erroSessao) throw erroSessao

        if (session?.user) {
          const { data, error } = await supabase
            .from('usuarios')
            .select('id,nome,codigo_acesso,empresa_id,usa_comissao')
            .eq('auth_user_id', session.user.id)
            .eq('ativo', true)
            .eq('role', 'funcionario')
            .maybeSingle()

          if (error) throw error

          if (data && CODIGOS_COM_SENHA[data.codigo_acesso]) {
            const podeGerenciarOS = data.codigo_acesso === '005'
              ? await verificarPermissaoGerenciarOSAtual()
              : false
            const tecnicoComComissao = data.usa_comissao === true && data.codigo_acesso !== '005'

            if (podeGerenciarOS || tecnicoComComissao) {
              const permissoes = await buscarPermissoesPWA(data.codigo_acesso)
              localStorage.removeItem(FUNCIONARIO_STORAGE_KEY)
              if (ativo) {
                setFuncionario({
                  id: data.id,
                  nome: data.nome,
                  codigo_acesso: data.codigo_acesso,
                  empresa_id: data.empresa_id ?? null,
                  usa_comissao: data.usa_comissao === true,
                  ...permissoes,
                  pode_gerenciar_os: podeGerenciarOS,
                })
              }
              return
            }
          }

          await supabase.auth.signOut()
        }

        // Os demais funcionários continuam entrando somente com o código.
        // A identificação salva no aparelho é revalidada no banco.
        const salvo = localStorage.getItem(FUNCIONARIO_STORAGE_KEY)
        if (!salvo) return

        const dados = JSON.parse(salvo) as Partial<FuncionarioLocal>
        const codigo = String(dados.codigo_acesso ?? '').trim()

        if (!dados.id || !/^\d{3}$/.test(codigo) || CODIGOS_COM_SENHA[codigo]) {
          localStorage.removeItem(FUNCIONARIO_STORAGE_KEY)
          return
        }

        const { data: funcionarios, error: erroFuncionario } = await supabase.rpc(
          'buscar_funcionario_por_codigo',
          { p_codigo: codigo },
        )
        if (erroFuncionario) throw erroFuncionario

        const perfil = Array.isArray(funcionarios) ? funcionarios[0] : null
        if (!perfil || perfil.id !== dados.id) {
          localStorage.removeItem(FUNCIONARIO_STORAGE_KEY)
          return
        }

        const { data: usaComissao, error: erroPermissao } = await supabase.rpc(
          'buscar_usa_comissao_por_codigo',
          { p_codigo: codigo },
        )
        if (erroPermissao) throw erroPermissao
        if (usaComissao) {
          localStorage.removeItem(FUNCIONARIO_STORAGE_KEY)
          return
        }

        const permissoes = await buscarPermissoesPWA(codigo)
        if (!permissoes.pode_dar_entrada && !permissoes.pode_criar_os) {
          localStorage.removeItem(FUNCIONARIO_STORAGE_KEY)
          return
        }

        const funcionarioLocal: FuncionarioLocal = {
          id: perfil.id,
          nome: perfil.nome,
          codigo_acesso: perfil.codigo_acesso,
          empresa_id: perfil.empresa_id ?? null,
          usa_comissao: false,
          ...permissoes,
          pode_gerenciar_os: false,
        }
        localStorage.setItem(FUNCIONARIO_STORAGE_KEY, JSON.stringify(funcionarioLocal))
        if (ativo) setFuncionario(funcionarioLocal)
      } catch (error) {
        console.error('ERRO AO RESTAURAR FUNCIONÁRIO:', error)
        localStorage.removeItem(FUNCIONARIO_STORAGE_KEY)
        await supabase.auth.signOut()
      } finally {
        if (ativo) setVerificandoSessao(false)
      }
    }

    void restaurarFuncionario()
    return () => {
      ativo = false
    }
  }, [])

  useEffect(() => {
    if (!funcionario) return

    if (telaPrincipal === 'entrada' && !funcionario.pode_dar_entrada) {
      setTelaPrincipal(funcionario.pode_criar_os ? 'nova_os' : (funcionario.pode_gerenciar_os ? 'ordens' : 'entrada'))
      setOrdemAberta(null)
      return
    }

    if (telaPrincipal === 'nova_os' && !funcionario.pode_criar_os) {
      setTelaPrincipal(funcionario.pode_dar_entrada ? 'entrada' : 'ordens')
      setOrdemAberta(null)
      return
    }

    if (
      (telaPrincipal === 'comissoes' && !funcionario.usa_comissao) ||
      (telaPrincipal === 'ordens' && !funcionario.usa_comissao && !funcionario.pode_criar_os && !funcionario.pode_gerenciar_os)
    ) {
      setTelaPrincipal(funcionario.pode_dar_entrada ? 'entrada' : (funcionario.pode_criar_os ? 'nova_os' : (funcionario.pode_gerenciar_os ? 'ordens' : 'entrada')))
      setOrdemAberta(null)
    }
  }, [funcionario, telaPrincipal])
  async function entrarComoFuncionario(codigoInformado?: string) {
    const codigo = (codigoInformado ?? codigoFuncionario)
      .trim()
      .replace(/\D/g, '')
      .slice(0, 3)
    const senha = senhaFuncionario
    const emailInterno = CODIGOS_COM_SENHA[codigo]
    const exigeSenha = Boolean(emailInterno)

    setErroFuncionario('')

    if (codigo.length !== 3) {
      setErroFuncionario('Digite o código de 3 números do funcionário.')
      return
    }
    if (exigeSenha && !senha) {
      setErroFuncionario('Este funcionário precisa informar sua senha individual.')
      return
    }

    setBuscandoFuncionario(true)
    try {
      let funcionarioLocal: FuncionarioLocal

      if (exigeSenha) {
        await supabase.auth.signOut()
        const { data: sessao, error: erroLogin } = await supabase.auth.signInWithPassword({
          email: emailInterno,
          password: senha,
        })
        if (erroLogin || !sessao.user) {
          throw new Error('Código ou senha incorretos, ou funcionário inativo.')
        }

        const { data: perfil, error: erroPerfil } = await supabase
          .from('usuarios')
          .select('id,nome,codigo_acesso,empresa_id,usa_comissao')
          .eq('auth_user_id', sessao.user.id)
          .eq('ativo', true)
          .eq('role', 'funcionario')
          .maybeSingle()

        const podeGerenciarOS = codigo === '005'
          ? await verificarPermissaoGerenciarOSAtual()
          : false
        const perfilAutorizado = perfil && perfil.codigo_acesso === codigo && (
          (perfil.usa_comissao === true && codigo !== '005') || podeGerenciarOS
        )
        if (erroPerfil || !perfilAutorizado) {
          await supabase.auth.signOut()
          throw new Error('A conta autenticada não corresponde às permissões deste funcionário.')
        }

        const permissoes = await buscarPermissoesPWA(codigo)
        funcionarioLocal = {
          id: perfil.id,
          nome: perfil.nome,
          codigo_acesso: perfil.codigo_acesso,
          empresa_id: perfil.empresa_id ?? null,
          usa_comissao: perfil.usa_comissao === true,
          ...permissoes,
          pode_gerenciar_os: podeGerenciarOS,
        }
        localStorage.removeItem(FUNCIONARIO_STORAGE_KEY)
      } else {
        await supabase.auth.signOut()
        const { data: funcionarios, error: erroBusca } = await supabase.rpc(
          'buscar_funcionario_por_codigo',
          { p_codigo: codigo },
        )
        if (erroBusca) throw erroBusca

        const perfil = Array.isArray(funcionarios) ? funcionarios[0] : null
        if (!perfil || perfil.codigo_acesso !== codigo) {
          throw new Error('Código não encontrado ou funcionário inativo.')
        }

        const { data: usaComissao, error: erroPermissao } = await supabase.rpc(
          'buscar_usa_comissao_por_codigo',
          { p_codigo: codigo },
        )
        if (erroPermissao) throw erroPermissao
        if (usaComissao) {
          throw new Error('Este funcionário precisa entrar com código e senha.')
        }

        const permissoes = await buscarPermissoesPWA(codigo)
        if (!permissoes.pode_dar_entrada && !permissoes.pode_criar_os) {
          throw new Error('Este funcionário não possui acesso liberado ao PWA.')
        }

        funcionarioLocal = {
          id: perfil.id,
          nome: perfil.nome,
          codigo_acesso: perfil.codigo_acesso,
          empresa_id: perfil.empresa_id ?? null,
          usa_comissao: false,
          ...permissoes,
          pode_gerenciar_os: false,
        }
        localStorage.setItem(FUNCIONARIO_STORAGE_KEY, JSON.stringify(funcionarioLocal))
      }

      setFuncionario(funcionarioLocal)
      setCodigoFuncionario('')
      setSenhaFuncionario('')
      setErroFuncionario('')
    } catch (error) {
      console.error('ERRO AO ENTRAR COMO FUNCIONÁRIO:', error)
      setErroFuncionario(
        error instanceof Error ? error.message : 'Não foi possível entrar. Confira o código e a senha.',
      )
    } finally {
      setBuscandoFuncionario(false)
    }
  }

  async function trocarFuncionario() {
    if (enviando || criandoOSDireta) return
    const confirmar = window.confirm(
      'Deseja sair da conta deste funcionário neste celular?',
    )
    if (!confirmar) return
    const { error } = await supabase.auth.signOut()
    if (error) {
      alert('Não foi possível encerrar a sessão. Tente novamente.')
      console.error('ERRO AO SAIR:', error)
      return
    }
    localStorage.removeItem(FUNCIONARIO_STORAGE_KEY)
    setFuncionario(null)
    setCodigoFuncionario('')
    setSenhaFuncionario('')
    setErroFuncionario('')
    setTelaPrincipal('entrada')
    setMinhasOrdens([])
    setOrdemAberta(null)
    setEntradaDaOrdem(null)
  }
  async function anexarNomesClientes(
    ordens: OrdemServicoPWA[],
  ): Promise<OrdemServicoPWA[]> {
    const entradasIds = Array.from(
      new Set(
        ordens
          .map(ordem => ordem.entrada_id)
          .filter((id): id is string => !!id),
      ),
    )
    if (entradasIds.length === 0) {
      return ordens
    }
    try {
      const { data, error } = await supabase
        .from('entradas_veiculos')
        .select('id,cliente_nome')
        .in('id', entradasIds)
      if (error) {
        console.warn(
          'Não foi possível carregar os nomes dos clientes das O.S.:',
          error,
        )
        return ordens
      }
      const clientes = new Map<string, string | null>(
        (data ?? []).map(item => [
          item.id,
          item.cliente_nome ?? null,
        ]),
      )
      return ordens.map(ordem => ({
        ...ordem,
        cliente_nome: ordem.entrada_id
          ? clientes.get(ordem.entrada_id) ?? ordem.cliente_nome ?? null
          : ordem.cliente_nome ?? null,
      }))
    } catch (error) {
      console.warn(
        'Erro ao anexar nomes dos clientes às O.S.:',
        error,
      )
      return ordens
    }
  }
  const ordemAbertaIdAtual = ordemAberta?.id ?? null
  const carregarMinhasOrdens =
    useCallback(async (mostrarCarregando = true) => {
      if (
        !funcionario?.id ||
        !funcionario.codigo_acesso ||
        (!funcionario.usa_comissao && !funcionario.pode_criar_os)
      ) {
        return
      }
      try {
        if (mostrarCarregando) {
          setCarregandoOrdens(true)
        }
        setErroOrdens('')
        const ordensUnicas = new Map<string, OrdemServicoPWA>()

        if (funcionario.pode_gerenciar_os) {
          const { data, error } = await supabase.rpc('buscar_os_equipe_pwa', { p_ordem_servico_id: null })
          if (error) throw error
          for (const ordem of (data ?? []) as OrdemServicoPWA[]) {
            ordensUnicas.set(ordem.id, ordem)
          }
        } else {
          // Técnicos com comissão continuam vendo somente as O.S. atribuídas a eles.
          if (funcionario.usa_comissao) {
            const { data, error } = await supabase.rpc('buscar_minhas_ordens_com_dados')
            if (error) throw error
            for (const ordem of (data ?? []) as OrdemServicoPWA[]) {
              ordensUnicas.set(ordem.id, ordem)
            }
          }

          // Funcionários com permissão de criar O.S. continuam vendo somente as próprias.
          if (funcionario.pode_criar_os) {
            const { data, error } = await supabase.rpc('buscar_minhas_os_criadas_pwa', {
              p_codigo: funcionario.codigo_acesso,
            })
            if (error) throw error
            for (const ordem of (data ?? []) as OrdemServicoPWA[]) {
              const anterior = ordensUnicas.get(ordem.id)
              ordensUnicas.set(ordem.id, { ...(anterior ?? {} as OrdemServicoPWA), ...ordem })
            }
          }
        }

        let ordensAtualizadas = await anexarNomesClientes(
          Array.from(ordensUnicas.values()),
        )
        // Para a O.S. atualmente aberta, consulta também a tabela diretamente.
        // Isso evita que o PWA fique com status antigo quando o painel acabou
        // de encerrar a O.S. ou alterou o responsável.
        if (ordemAbertaIdAtual && !funcionario.pode_gerenciar_os) {
          try {
            const { data: ordemDireta, error: erroDireto } =
              await supabase
                .from('ordens_servico')
                .select(
                  `
                  id,
                  empresa_id,
                  entrada_id,
                  responsavel_id,
                  numero,
                  titulo,
                  descricao,
                  status,
                  prioridade,
                  data_entrada,
                  data_inicio,
                  data_conclusao,
                  observacoes,
                  competencia_comissao,
                  percentual_comissao,
                  valor_servicos,
                  valor_pecas,
                  valor_total,
                  valor_comissao,
                  updated_at
                `,
                )
                .eq('id', ordemAbertaIdAtual)
                .maybeSingle()
            if (!erroDireto && ordemDireta) {
              const ordemDoResultadoRPC = ordensAtualizadas.find(ordem => ordem.id === ordemAbertaIdAtual)
              const ordemDiretaComCliente = (await anexarNomesClientes([{
                ...(ordemDireta as OrdemServicoPWA),
                ...(ordemDoResultadoRPC ?? {}),
              }]))[0]
              const indice = ordensAtualizadas.findIndex(
                ordem => ordem.id === ordemAbertaIdAtual,
              )
              ordensAtualizadas =
                indice >= 0
                  ? ordensAtualizadas.map(ordem =>
                      ordem.id === ordemAbertaIdAtual
                        ? ordemDiretaComCliente
                        : ordem,
                    )
                  : [ordemDiretaComCliente, ...ordensAtualizadas]
              setOrdemAberta(ordemDiretaComCliente)
            } else {
              setOrdemAberta(atual => {
                if (!atual) return atual
                return (
                  ordensAtualizadas.find(
                    ordem => ordem.id === atual.id,
                  ) || atual
                )
              })
            }
          } catch (error) {
            console.warn(
              'Não foi possível sincronizar diretamente a O.S. aberta:',
              error,
            )
            setOrdemAberta(atual => {
              if (!atual) return atual
              return (
                ordensAtualizadas.find(
                  ordem => ordem.id === atual.id,
                ) || atual
              )
            })
          }
        }
        setMinhasOrdens(ordensAtualizadas)
      } catch (error: any) {
        console.error(
          'ERRO AO CARREGAR MINHAS OS:',
          error,
        )
        if (mostrarCarregando) {
          setMinhasOrdens([])
        }
        setErroOrdens(
          error?.message ||
            'Não foi possível carregar suas Ordens de Serviço.',
        )
      } finally {
        if (mostrarCarregando) {
          setCarregandoOrdens(false)
        }
      }
    }, [
      funcionario?.id,
      funcionario?.codigo_acesso,
      funcionario?.usa_comissao,
      funcionario?.pode_criar_os,
      funcionario?.pode_gerenciar_os,
      ordemAbertaIdAtual,
    ])
  useEffect(() => {
    const telaComDadosOSAtualizados =
      telaPrincipal === 'ordens' || telaPrincipal === 'comissoes'

    if (!funcionario?.id || !telaComDadosOSAtualizados) {
      return
    }

    // Busca novamente as OS sempre que abrir Minhas OS ou Minhas Comissões.
    // Isso garante que a competência manual gravada no painel seja refletida
    // no resumo do técnico, mesmo sem sair e entrar novamente no aplicativo.
    void carregarMinhasOrdens()

    // Em Minhas OS, sincroniza o status com frequência.
    // Em Minhas Comissões, atualiza o resumo periodicamente sem sobrecarregar.
    const intervaloMs = telaPrincipal === 'ordens' ? 5000 : 30000
    const intervalo = window.setInterval(() => {
      void carregarMinhasOrdens(false)
    }, intervaloMs)

    return () => {
      window.clearInterval(intervalo)
    }
  }, [
    funcionario?.id,
    telaPrincipal,
    carregarMinhasOrdens,
  ])
  useEffect(() => {
    if (!funcionario?.pode_gerenciar_os) {
      setTecnicosFiltroOS([])
      return
    }
    let ativo = true
    async function carregarTecnicosFiltroOS() {
      const { data, error } = await supabase.rpc('buscar_tecnicos_filtro_os_pwa')
      if (error) {
        console.error('ERRO AO CARREGAR TÉCNICOS PARA FILTRO:', error)
        return
      }
      if (ativo) setTecnicosFiltroOS((data ?? []) as Array<{ id: string; nome: string }>)
    }
    void carregarTecnicosFiltroOS()
    return () => { ativo = false }
  }, [funcionario?.id, funcionario?.pode_gerenciar_os])

  const mesAtual = obterMesAtualCuiaba()
  const ordensVisiveis = useMemo(() => {
    if (funcionario?.pode_gerenciar_os) {
      let filtradas = [...minhasOrdens]
      if (filtroGerencialOS === 'criadas') {
        filtradas = filtradas.filter(ordem => ordem.criado_por_id === funcionario.id)
      } else if (filtroGerencialOS === 'tecnico') {
        filtradas = tecnicoSelecionadoOS
          ? filtradas.filter(ordem => ordem.responsavel_id === tecnicoSelecionadoOS)
          : []
      } else if (filtroGerencialOS === 'sem_tecnico') {
        filtradas = filtradas.filter(ordem => !ordem.responsavel_id)
      }
      return filtradas.sort((a, b) =>
        new Date(b.updated_at || b.data_entrada || 0).getTime() -
        new Date(a.updated_at || a.data_entrada || 0).getTime(),
      )
    }

    const abertas = minhasOrdens.filter(
      ordem => !statusOSFechada(ordem.status),
    )
    const encerradasDoMes = minhasOrdens.filter(
      ordem =>
        statusOSFechada(ordem.status) &&
        (!funcionario?.usa_comissao || obterMesDaDataCuiaba(ordem.data_conclusao) === mesOS),
    )
    const ordenarMaisRecentes = (
      primeira: OrdemServicoPWA,
      segunda: OrdemServicoPWA,
      campo: 'data_entrada' | 'data_conclusao',
    ) => {
      const dataPrimeira = new Date(
        primeira[campo] || 0,
      ).getTime()
      const dataSegunda = new Date(
        segunda[campo] || 0,
      ).getTime()
      return dataSegunda - dataPrimeira
    }
    abertas.sort((a, b) =>
      ordenarMaisRecentes(a, b, 'data_entrada'),
    )
    encerradasDoMes.sort((a, b) =>
      ordenarMaisRecentes(a, b, 'data_conclusao'),
    )
    return [...abertas, ...encerradasDoMes]
  }, [minhasOrdens, mesOS, funcionario?.usa_comissao, funcionario?.pode_gerenciar_os, funcionario?.id, filtroGerencialOS, tecnicoSelecionadoOS])
  const comissoesDoMes = minhasOrdens.filter(ordem => {
    if (!statusEntraNaComissao(ordem.status)) return false
    const competencia = ordem.competencia_comissao
      ? String(ordem.competencia_comissao).slice(0, 7)
      : obterMesDaDataCuiaba(ordem.data_entrada)
    return competencia === mesComissao
  })
  const resumoMinhasComissoes = useMemo(() => {
    const clientesMap = new Map<
      string,
      {
        nome: string
        ordens: number
        servicos: number
        valorServicos: number
        comissao: number
      }
    >()
    let totalServicos = 0
    let totalComissao = 0
    for (const ordem of comissoesDoMes) {
      const cliente =
        ordem.cliente_nome?.trim() || 'Cliente não informado'
      const chave = cliente.toLocaleLowerCase('pt-BR')
      const valorServicos = Number(ordem.valor_servicos ?? 0)
      const valorComissao = Number(ordem.valor_comissao ?? 0)
      totalServicos += valorServicos
      totalComissao += valorComissao
      const atual = clientesMap.get(chave)
      if (atual) {
        atual.ordens += 1
        atual.servicos += valorServicos > 0 ? 1 : 0
        atual.valorServicos += valorServicos
        atual.comissao += valorComissao
      } else {
        clientesMap.set(chave, {
          nome: cliente,
          ordens: 1,
          servicos: valorServicos > 0 ? 1 : 0,
          valorServicos,
          comissao: valorComissao,
        })
      }
    }
    return {
      ordens: comissoesDoMes.length,
      clientes: Array.from(clientesMap.values()).sort((a, b) =>
        a.nome.localeCompare(b.nome, 'pt-BR'),
      ),
      totalServicos,
      totalComissao,
    }
  }, [comissoesDoMes])
  async function buscarOrdemAtualPorCodigo(
    ordemId: string,
  ): Promise<OrdemServicoPWA | null> {
    if (!funcionario?.id) {
      return null
    }

    if (funcionario.pode_gerenciar_os) {
      const { data, error } = await supabase.rpc('buscar_os_equipe_pwa', {
        p_ordem_servico_id: ordemId,
      })
      if (error) throw error
      const ordemAtual = ((data ?? []) as OrdemServicoPWA[])[0] ?? null
      if (ordemAtual) {
        setMinhasOrdens(anterior => {
          const existe = anterior.some(item => item.id === ordemId)
          return existe
            ? anterior.map(item => item.id === ordemId ? ordemAtual : item)
            : [ordemAtual, ...anterior]
        })
        setOrdemAberta(ordemAtual)
      }
      return ordemAtual
    }

    if (funcionario.pode_criar_os) {
      try {
        const { data: minhasCriadas, error: erroMinhasCriadas } = await supabase.rpc(
          'buscar_minhas_os_criadas_pwa',
          { p_codigo: funcionario.codigo_acesso },
        )
        if (erroMinhasCriadas) throw erroMinhasCriadas
        const ordemCriada = ((minhasCriadas ?? []) as OrdemServicoPWA[]).find(
          ordem => ordem.id === ordemId,
        ) || null
        if (ordemCriada) {
          setMinhasOrdens(anterior => {
            const existe = anterior.some(ordem => ordem.id === ordemId)
            return existe
              ? anterior.map(ordem => ordem.id === ordemId ? ordemCriada : ordem)
              : [ordemCriada, ...anterior]
          })
          setOrdemAberta(ordemCriada)
          return ordemCriada
        }
      } catch (error) {
        console.warn('Não foi possível consultar a O.S. criada pelo funcionário:', error)
      }
    }

    // Primeiro lê diretamente a O.S. pelo ID. O status retornado aqui é o
    // estado atual do banco, inclusive depois que o painel a encerrou.
    try {
      const { data: ordemDireta, error: erroDireto } =
        await supabase
          .from('ordens_servico')
          .select(
            `
            id,
            empresa_id,
            entrada_id,
            responsavel_id,
            numero,
            titulo,
            descricao,
            status,
            prioridade,
            data_entrada,
            data_inicio,
            data_conclusao,
            observacoes,
            competencia_comissao,
            percentual_comissao,
            valor_servicos,
            valor_pecas,
            valor_total,
            valor_comissao,
            updated_at
          `,
          )
          .eq('id', ordemId)
          .maybeSingle()
      if (!erroDireto && ordemDireta) {
        let ordemParaAtualizar = ordemDireta as OrdemServicoPWA
        if (!ordemDireta.entrada_id) {
          const { data: ordensComDados, error: erroDados } = await supabase.rpc('buscar_minhas_ordens_com_dados')
          if (!erroDados) {
            const ordemComDados = (ordensComDados ?? []).find((item: OrdemServicoPWA) => item.id === ordemId)
            if (ordemComDados) ordemParaAtualizar = { ...ordemParaAtualizar, ...ordemComDados }
          }
        }
        const ordemComCliente = (await anexarNomesClientes([ordemParaAtualizar]))[0]
        setMinhasOrdens(anterior => {
          const existe = anterior.some(
            ordem => ordem.id === ordemId,
          )
          return existe
            ? anterior.map(ordem =>
                ordem.id === ordemId
                  ? ordemComCliente
                  : ordem,
              )
            : [ordemComCliente, ...anterior]
        })
        setOrdemAberta(ordemComCliente)
        return ordemComCliente
      }
    } catch (error) {
      console.warn(
        'Consulta direta da O.S. falhou; usando a RPC como fallback:',
        error,
      )
    }
    const {
      data,
      error,
    } = await supabase.rpc('buscar_minhas_ordens_com_dados')
    if (error) {
      throw error
    }
    const ordensAtualizadas =
      await anexarNomesClientes(
        (data ?? []) as OrdemServicoPWA[],
      )
    const ordemAtual =
      ordensAtualizadas.find(
        ordem => ordem.id === ordemId,
      ) || null
    setMinhasOrdens(ordensAtualizadas)
    if (ordemAtual) {
      setOrdemAberta(ordemAtual)
    }
    return ordemAtual
  }
  async function abrirMinhaOS(
    ordem: OrdemServicoPWA,
  ) {
    if (!funcionario) {
      return
    }
    setModoEdicaoGerencialOS(false)
    try {
      setCarregandoDetalhesOS(true)
      setErroOrdens('')
      // Nunca abrimos a O.S. usando apenas o status antigo que veio
      // da lista. Primeiro buscamos o status atual no banco.
      const ordemAtual =
        await buscarOrdemAtualPorCodigo(ordem.id)
      const ordemParaAbrir =
        ordemAtual || ordem
      setOrdemAberta(ordemParaAbrir)
      if (funcionario.pode_gerenciar_os) {
        setPercentualDescontoGerente(
          String(Number(ordemParaAbrir.percentual_desconto ?? 0).toFixed(2)).replace('.', ','),
        )
      }
      setEntradaDaOrdem(null)
      setTarefasOriginais([])
      const entradaPromise =
        ordemParaAbrir.entrada_id && !funcionario.pode_gerenciar_os
          ? supabase
              .from('entradas_veiculos')
              .select(
                `
                id,
                empresa_id,
                placa,
                ano,
                modelo,
                cliente_nome,
                telefone,
                observacao,
                frota,
                criado_em,
                tipo_entrada,
                tipo_peca,
                descricao_peca,
                foto_url,
                foto_url_2
              `,
              )
              .eq('id', ordemParaAbrir.entrada_id)
              .maybeSingle()
          : Promise.resolve({
              data: null,
              error: null,
            })
      const tarefasPromise =
        funcionario.pode_gerenciar_os
          ? supabase.rpc('buscar_itens_os_equipe_pwa', {
              p_ordem_servico_id: ordemParaAbrir.id,
            })
          : ordemParaAbrir.criado_por_id === funcionario.id
          ? supabase.rpc('buscar_itens_minha_os_criada_pwa', {
              p_codigo: funcionario.codigo_acesso,
              p_ordem_servico_id: ordemParaAbrir.id,
            })
          : supabase
              .from('os_tarefas')
              .select(
                `
                id,
                ordem_servico_id,
                responsavel_id,
                titulo,
                descricao,
                quantidade,
                valor_unitario,
                valor_total,
                ordem,
                tipo
              `,
              )
              .eq('ordem_servico_id', ordemParaAbrir.id)
              .order('ordem', { ascending: true })
      const [
        entradaResult,
        tarefasResult,
      ] = await Promise.all([
        entradaPromise,
        tarefasPromise,
      ])
      if (entradaResult.error) {
        throw entradaResult.error
      }
      if (tarefasResult.error) {
        throw tarefasResult.error
      }
      setEntradaDaOrdem(
        (entradaResult.data as EntradaOS | null) ??
          (!ordemParaAbrir.entrada_id || funcionario.pode_gerenciar_os ? {
            id: '',
            empresa_id: ordemParaAbrir.empresa_id,
            placa: ordemParaAbrir.placa ?? null,
            ano: ordemParaAbrir.ano ?? null,
            modelo: ordemParaAbrir.modelo ?? null,
            cliente_nome: ordemParaAbrir.cliente_nome ?? null,
            telefone: ordemParaAbrir.telefone ?? null,
            observacao: ordemParaAbrir.observacoes ?? null,
            frota: null,
            criado_em: ordemParaAbrir.data_entrada,
            tipo_entrada: ordemParaAbrir.tipo_os ?? 'peca',
            tipo_peca: null,
            descricao_peca: ordemParaAbrir.descricao ?? null,
            foto_url: null,
            foto_url_2: null,
          } as EntradaOS : null),
      )
      const tarefas =
        (tarefasResult.data ??
          []) as TarefaExistente[]
      setTarefasOriginais(tarefas)
      const converterTarefaParaLinha = (
        tarefa: TarefaExistente,
      ): LinhaServico => ({
        id: tarefa.id,
        descricao:
          tarefa.descricao?.trim() ||
          tarefa.titulo?.trim() ||
          '',
        quantidade: String(
          tarefa.quantidade ?? 1,
        ),
        valor: Number(
          tarefa.valor_unitario ??
            tarefa.valor_total ??
            0,
        )
          .toFixed(2)
          .replace('.', ','),
      })
      const servicosExistentes = tarefas
        .filter(tarefa => tarefa.tipo !== 'peca')
        .map(converterTarefaParaLinha)
      const pecasExistentes = tarefas
        .filter(tarefa => tarefa.tipo === 'peca')
        .map(converterTarefaParaLinha)
      if (servicosExistentes.length === 0) {
        servicosExistentes.push(
          criarLinhaServico(),
        )
      } else if (
        !statusOSFechada(ordemParaAbrir.status)
      ) {
        servicosExistentes.push(
          criarLinhaServico(),
        )
      }
      setLinhasServico(
        servicosExistentes,
      )
      setLinhasPecas(
        pecasExistentes,
      )
    } catch (error: any) {
      console.error(
        'ERRO AO ABRIR OS:',
        error,
      )
      setErroOrdens(
        error?.message ||
          'Não foi possível abrir a Ordem de Serviço.',
      )
      setLinhasServico([
        criarLinhaServico(),
      ])
      setLinhasPecas([])
    } finally {
      setCarregandoDetalhesOS(false)
    }
  }
  const osEncerrada = !!ordemAberta && statusOSFechada(ordemAberta.status)
  const osEditavel =
    !!ordemAberta &&
    ordemAberta.status !== 'cancelada' &&
    (
      !osEncerrada ||
      (funcionario?.pode_gerenciar_os === true && modoEdicaoGerencialOS)
    )
  useEffect(() => {
    try {
      const salvo = localStorage.getItem(
        SERVICOS_MEMORIA_STORAGE_KEY,
      )
      if (!salvo) {
        return
      }
      const lista = JSON.parse(salvo)
      if (!Array.isArray(lista)) {
        return
      }
      const limpa = lista
        .filter(
          item =>
            typeof item === 'string' &&
            item.trim().length > 0,
        )
        .map(item => item.trim())
      setServicosMemoria(limpa)
    } catch (error) {
      console.warn(
        'Não foi possível carregar a memória de serviços:',
        error,
      )
    }
  }, [])
  function listaCompletaDeServicos() {
    const nomes = [
      ...SERVICOS_BASE_SUGESTAO,
      ...servicosMemoria,
    ]
    const vistos = new Set<string>()
    const resultado: string[] = []
    for (const nome of nomes) {
      const texto = String(nome || '').trim()
      const chave = normalizarTextoBusca(texto)
      if (!texto || vistos.has(chave)) {
        continue
      }
      vistos.add(chave)
      resultado.push(texto)
    }
    return resultado
  }
  function obterSugestoesServico(
    texto: string,
  ) {
    const busca = normalizarTextoBusca(texto)
    if (!busca) {
      return []
    }
    return listaCompletaDeServicos()
      .filter(item => {
        const nome = normalizarTextoBusca(item)
        return nome.includes(busca)
      })
      .sort((a, b) => {
        const nomeA = normalizarTextoBusca(a)
        const nomeB = normalizarTextoBusca(b)
        const comecaA = nomeA.startsWith(busca)
        const comecaB = nomeB.startsWith(busca)
        if (comecaA !== comecaB) {
          return comecaA ? -1 : 1
        }
        return a.localeCompare(b, 'pt-BR')
      })
      .slice(0, 7)
  }
  function memorizarServico(descricao: string) {
    const texto = descricao.trim()
    if (!texto) {
      return
    }
    setServicosMemoria(anterior => {
      const existente = anterior.some(
        item =>
          normalizarTextoBusca(item) ===
          normalizarTextoBusca(texto),
      )
      const novaLista = existente
        ? anterior
        : [texto, ...anterior].slice(0, 80)
      try {
        localStorage.setItem(
          SERVICOS_MEMORIA_STORAGE_KEY,
          JSON.stringify(novaLista),
        )
      } catch (error) {
        console.warn(
          'Não foi possível salvar a memória de serviços:',
          error,
        )
      }
      return novaLista
    })
  }
  function selecionarSugestaoServico(
    index: number,
    descricao: string,
  ) {
    atualizarLinha(
      'servico',
      index,
      'descricao',
      descricao,
    )
    memorizarServico(descricao)
    setIndiceServicoComSugestao(null)
  }
  function adicionarLinha(
    tipo: 'servico' | 'peca',
  ) {
    if (!osEditavel) {
      return
    }
    if (tipo === 'servico') {
      setLinhasServico(anterior => [
        ...anterior,
        criarLinhaServico(),
      ])
      return
    }
    setLinhasPecas(anterior => [
      ...anterior,
      criarLinhaServico(),
    ])
  }
  function atualizarLinha(
    tipo: 'servico' | 'peca',
    index: number,
    campo:
      | 'descricao'
      | 'quantidade'
      | 'valor',
    valor: string,
  ) {
    if (!osEditavel) {
      return
    }
    const setter =
      tipo === 'servico'
        ? setLinhasServico
        : setLinhasPecas
    setter(anterior => {
      const novas = [...anterior]
      novas[index] = {
        ...novas[index],
        [campo]: valor,
      }
      return novas
    })
  }
  function totalDasLinhas(
    linhas: LinhaServico[],
  ) {
    return linhas.reduce(
      (total, linha) => {
        const quantidade =
          converterNumero(
            linha.quantidade,
          ) || 1
        const valor =
          converterNumero(linha.valor)
        return total + quantidade * valor
      },
      0,
    )
  }
  const totalServicos =
    totalDasLinhas(linhasServico)
  const totalPecas =
    totalDasLinhas(linhasPecas)
  const totalOrdemAberta =
    totalServicos + totalPecas
  async function salvarMinhaOSCriada() {
    if (!ordemAberta || !funcionario || ordemAberta.criado_por_id !== funcionario.id) return
    if (finalizacaoEmAndamento.current) return
    if (!osEditavel) {
      alert('Esta O.S. está encerrada ou cancelada e não pode mais ser alterada.')
      return
    }

    const linhas = [
      ...linhasServico.map(linha => ({ ...linha, tipo: 'servico' as const })),
      ...linhasPecas.map(linha => ({ ...linha, tipo: 'peca' as const })),
    ]
    const linhasComDescricao = linhas.filter(linha => linha.descricao.trim())
    const itens = linhasComDescricao.map((linha, index) => ({
      id: linha.id || null,
      tipo: linha.tipo,
      descricao: linha.descricao.trim(),
      quantidade: linha.quantidade.trim() ? converterNumero(linha.quantidade) : 1,
      valor_unitario: linha.valor.trim() ? converterNumero(linha.valor) : 0,
      ordem: index + 1,
    }))

    if (itens.some(item => !Number.isFinite(item.quantidade) || item.quantidade <= 0)) {
      alert('A quantidade de cada item deve ser maior que zero.')
      return
    }
    if (itens.some(item => !Number.isFinite(item.valor_unitario) || item.valor_unitario < 0)) {
      alert('O valor dos itens não pode ser negativo.')
      return
    }

    try {
      finalizacaoEmAndamento.current = true
      setFinalizandoOS(true)
      const { error } = await supabase.rpc('salvar_itens_minha_os_criada_pwa', {
        p_codigo: funcionario.codigo_acesso,
        p_ordem_servico_id: ordemAberta.id,
        p_itens: itens,
      })
      if (error) throw error
      alert('Alterações da O.S. salvas com sucesso!')
      await abrirMinhaOS(ordemAberta)
      await carregarMinhasOrdens(false)
    } catch (error: any) {
      console.error('ERRO AO SALVAR O.S. CRIADA:', error)
      alert(error?.message || 'Não foi possível salvar as alterações da O.S.')
    } finally {
      finalizacaoEmAndamento.current = false
      setFinalizandoOS(false)
    }
  }
  function editarOSGerenciada() {
    if (!ordemAberta || !funcionario?.pode_gerenciar_os) return
    if (ordemAberta.status === 'cancelada') {
      alert('Uma O.S. cancelada não pode ser editada por esta tela.')
      return
    }
    setModoEdicaoGerencialOS(true)
  }
  async function salvarOSGerenciada(encerrarDepois = false) {
    if (!ordemAberta || !funcionario?.pode_gerenciar_os || finalizacaoEmAndamento.current) return
    if (!osEditavel) {
      alert('Esta O.S. está encerrada. Reabra antes de editar.')
      return
    }

    const linhas = [
      ...linhasServico.map(linha => ({ ...linha, tipo: 'servico' as const })),
      ...linhasPecas.map(linha => ({ ...linha, tipo: 'peca' as const })),
    ]
    const itens = linhas
      .filter(linha => linha.descricao.trim())
      .map((linha, index) => ({
        id: linha.id || null,
        tipo: linha.tipo,
        descricao: linha.descricao.trim(),
        quantidade: linha.quantidade.trim() ? converterNumero(linha.quantidade) : 1,
        valor_unitario: linha.valor.trim() ? converterNumero(linha.valor) : 0,
        ordem: index + 1,
      }))

    if (itens.some(item => !Number.isFinite(item.quantidade) || item.quantidade <= 0)) {
      alert('A quantidade de cada item deve ser maior que zero.')
      return
    }
    if (itens.some(item => !Number.isFinite(item.valor_unitario) || item.valor_unitario < 0)) {
      alert('O preço dos itens não pode ser negativo.')
      return
    }
    const desconto = converterNumero(percentualDescontoGerente)
    if (!Number.isFinite(desconto) || desconto < 0 || desconto > 100) {
      alert('O desconto deve ficar entre 0 e 100%.')
      return
    }

    try {
      finalizacaoEmAndamento.current = true
      setFinalizandoOS(true)
      const { data, error } = await supabase.rpc('salvar_os_equipe_pwa', {
        p_ordem_servico_id: ordemAberta.id,
        p_itens: itens,
        p_percentual_desconto: desconto,
      })
      if (error) throw error
      const salvo = Array.isArray(data) ? data[0] : data
      if (!salvo) throw new Error('O banco não retornou a O.S. atualizada.')

      if (encerrarDepois) {
        const { error: erroStatus } = await supabase.rpc('alterar_status_os_equipe_pwa', {
          p_ordem_servico_id: ordemAberta.id,
          p_novo_status: 'concluida',
        })
        if (erroStatus) throw erroStatus
      }

      await carregarMinhasOrdens(false)
      const mensagem = encerrarDepois
        ? 'O.S. salva e encerrada com sucesso!'
        : 'Alterações da O.S. salvas com sucesso!'
      alert(mensagem)
      await abrirMinhaOS(ordemAberta)
    } catch (error: any) {
      console.error('ERRO AO SALVAR O.S. DA EQUIPE:', error)
      alert(error?.message || 'Não foi possível salvar a O.S.')
    } finally {
      finalizacaoEmAndamento.current = false
      setFinalizandoOS(false)
    }
  }

  async function reabrirOSGerenciada() {
    if (!ordemAberta || !funcionario?.pode_gerenciar_os || finalizacaoEmAndamento.current) return
    if (ordemAberta.status === 'cancelada') {
      alert('Uma O.S. cancelada não pode ser reaberta por esta tela.')
      return
    }
    if (!window.confirm(`Deseja reabrir a O.S. #${ordemAberta.numero ?? ''}?`)) return
    try {
      finalizacaoEmAndamento.current = true
      setFinalizandoOS(true)
      const { error } = await supabase.rpc('alterar_status_os_equipe_pwa', {
        p_ordem_servico_id: ordemAberta.id,
        p_novo_status: 'em_andamento',
      })
      if (error) throw error
      alert('O.S. reaberta com sucesso!')
      await carregarMinhasOrdens(false)
      await abrirMinhaOS(ordemAberta)
    } catch (error: any) {
      console.error('ERRO AO REABRIR O.S.:', error)
      alert(error?.message || 'Não foi possível reabrir a O.S.')
    } finally {
      finalizacaoEmAndamento.current = false
      setFinalizandoOS(false)
    }
  }

  async function finalizarEnviarOS() {
    if (
      !ordemAberta ||
      !funcionario
    ) {
      return
    }
    // Protege contra dois toques rápidos no botão. Sem esta trava,
    // duas requisições podem inserir a mesma linha de serviço.
    if (finalizacaoEmAndamento.current) {
      return
    }
    if (!osEditavel) {
      alert(
        'Esta O.S. está encerrada e está disponível somente para visualização.',
      )
      return
    }
    try {
      finalizacaoEmAndamento.current = true
      setFinalizandoOS(true)
      // CONFIRMA O STATUS REAL ANTES DE ALTERAR QUALQUER TAREFA.
      // Se o painel já encerrou a O.S., o PWA para imediatamente
      // e não envia nenhuma alteração.
      const ordemAtual =
        await buscarOrdemAtualPorCodigo(ordemAberta.id)
      if (!ordemAtual) {
        throw new Error(
          'Esta O.S. não está mais disponível para este funcionário.',
        )
      }
      if (statusOSFechada(ordemAtual.status)) {
        setOrdemAberta(ordemAtual)
        await abrirMinhaOS(ordemAtual)
        alert(
          'Esta O.S. já foi encerrada pelo painel. Não é mais possível fazer alterações.',
        )
        return
      }
      // Usa o estado recém-consultado como fonte da verdade.
      setOrdemAberta(ordemAtual)
      const linhasPreenchidas = [
        ...linhasServico.map(linha => ({
          ...linha,
          tipo: 'servico' as const,
        })),
        ...linhasPecas.map(linha => ({
          ...linha,
          tipo: 'peca' as const,
        })),
      ]
        .map((linha, index) => {
          const quantidade =
            converterNumero(
              linha.quantidade,
            )
          const valor =
            converterNumero(linha.valor)
          return {
            ...linha,
            index,
            descricao:
              linha.descricao.trim(),
            quantidadeNumero:
              quantidade > 0
                ? quantidade
                : 1,
            valorNumero: valor,
          }
        })
        .filter(
          linha =>
            linha.descricao ||
            linha.valorNumero > 0,
        )
      let totalServicosSalvo = 0
      let totalPecasSalvo = 0
      const idsMantidos =
        new Set<string>()
      for (
        let i = 0;
        i < linhasPreenchidas.length;
        i++
      ) {
        const linha =
          linhasPreenchidas[i]
        const quantidade =
          linha.quantidadeNumero
        const valor =
          linha.valorNumero
        const valorTotal =
          quantidade * valor
        if (linha.tipo === 'servico') {
          totalServicosSalvo += valorTotal
        } else {
          totalPecasSalvo += valorTotal
        }
        if (linha.id) {
          idsMantidos.add(
            linha.id,
          )
          const { error } =
            await supabase
              .from('os_tarefas')
              .update({
                responsavel_id:
                  funcionario.id,
                titulo:
                  linha.descricao ||
                  (linha.tipo === 'peca'
                    ? 'Peça / Produto'
                    : 'Serviço'),
                descricao:
                  linha.descricao ||
                  null,
                tipo: linha.tipo,
                quantidade,
                valor_unitario:
                  valor,
                valor_total:
                  valorTotal,
                ordem: i + 1,
                status: 'concluida',
                data_conclusao:
                  new Date().toISOString(),
                updated_at:
                  new Date().toISOString(),
              })
              .eq(
                'id',
                linha.id,
              )
              .eq(
                'ordem_servico_id',
                ordemAberta.id,
              )
          if (error) {
            throw error
          }
        } else {
          const {
            data: novaTarefa,
            error,
          } = await supabase
            .from('os_tarefas')
            .insert({
              ordem_servico_id:
                ordemAberta.id,
              servico_id: null,
              responsavel_id:
                funcionario.id,
              titulo:
                linha.descricao ||
                (linha.tipo === 'peca'
                  ? 'Peça / Produto'
                  : 'Serviço'),
              descricao:
                linha.descricao ||
                null,
              tipo: linha.tipo,
              status: 'concluida',
              prioridade: 'normal',
              ordem: i + 1,
              quantidade,
              valor_unitario:
                valor,
              valor_total:
                valorTotal,
              data_conclusao:
                new Date().toISOString(),
              updated_at:
                new Date().toISOString(),
            })
            .select('id')
            .maybeSingle()
          if (error) {
            throw error
          }
          if (novaTarefa?.id) {
            idsMantidos.add(
              novaTarefa.id,
            )
          }
        }
      }
      const idsAntigos =
        tarefasOriginais.map(
          tarefa => tarefa.id,
        )
      const idsParaExcluir =
        idsAntigos.filter(
          tarefaId =>
            !idsMantidos.has(
              tarefaId,
            ),
        )
      if (idsParaExcluir.length > 0) {
        const {
          error: erroExclusao,
        } = await supabase
          .from('os_tarefas')
          .delete()
          .in('id', idsParaExcluir)
          .eq(
            'ordem_servico_id',
            ordemAberta.id,
          )
        if (erroExclusao) {
          console.warn(
            'Não foi possível excluir tarefas removidas:',
            erroExclusao,
          )
        }
      }
      const agora =
        new Date().toISOString()
      // O PWA entra pelo código do funcionário e não por uma sessão
      // administrativa do Supabase. A finalização usa uma RPC segura
      // no banco para gravar a O.S. como servico_finalizado.
      const { data: osSalva, error: erroOS } =
        await supabase.rpc('finalizar_minha_os', {
          p_ordem_servico_id: ordemAberta.id,
          p_valor_servicos: totalServicosSalvo,
          p_valor_pecas: totalPecasSalvo,
        })
      if (erroOS) {
        throw erroOS
      }
      if (!osSalva || osSalva.status !== 'servico_finalizado') {
        throw new Error(
          'A O.S. não foi gravada como finalizada. Atualize a tela e tente novamente.',
        )
      }
      const osAtualizada: OrdemServicoPWA = {
        ...ordemAberta,
        status: 'servico_finalizado',
        responsavel_id:
          funcionario.id,
        valor_servicos: totalServicosSalvo,
        valor_pecas: totalPecasSalvo,
        valor_total:
          totalServicosSalvo + totalPecasSalvo,
        data_conclusao: agora,
        updated_at: agora,
      }
      setMinhasOrdens(anterior =>
        anterior.map(ordem =>
          ordem.id === ordemAberta.id
            ? {
                ...ordem,
                status:
                  'servico_finalizado',
                responsavel_id:
                  funcionario.id,
                valor_servicos: totalServicosSalvo,
                valor_pecas: totalPecasSalvo,
                valor_total:
                  totalServicosSalvo + totalPecasSalvo,
                data_conclusao:
                  agora,
                updated_at: agora,
              }
            : ordem,
        ),
      )
      await abrirMinhaOS(osAtualizada)
      for (const linha of linhasPreenchidas) {
        if (linha.tipo === 'servico' && linha.descricao) {
          memorizarServico(linha.descricao)
        }
      }
      alert(
        'O.S. finalizada e enviada com sucesso!',
      )
    } catch (error: any) {
      console.error(
        'ERRO AO FINALIZAR OS:',
        error,
      )
      alert(
        error?.message ||
          'Não foi possível finalizar a O.S.',
      )
    } finally {
      finalizacaoEmAndamento.current = false
      setFinalizandoOS(false)
    }
  }
  function formatarDataHora(
    data: string | null,
  ) {
    if (!data) {
      return ''
    }
    const date = new Date(data)
    if (
      Number.isNaN(date.getTime())
    ) {
      return ''
    }
    return new Intl.DateTimeFormat(
      'pt-BR',
      {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'America/Cuiaba',
      },
    ).format(date)
  }
  function formatarMoeda(
    valor:
      | number
      | string
      | null
      | undefined,
  ) {
    const numero = Number(valor || 0)
    return new Intl.NumberFormat(
      'pt-BR',
      {
        style: 'currency',
        currency: 'BRL',
      },
    ).format(numero)
  }
  function arquivoParaBase64(
    arquivo: File,
  ): Promise<string> {
    return new Promise(
      (
        resolve,
        reject,
      ) => {
        const reader =
          new FileReader()
        reader.onload = () => {
          if (
            typeof reader.result ===
            'string'
          ) {
            resolve(reader.result)
          } else {
            reject(
              new Error(
                'Não foi possível ler a foto.',
              ),
            )
          }
        }
        reader.onerror = () => {
          reject(
            new Error(
              'Erro ao ler a foto.',
            ),
          )
        }
        reader.readAsDataURL(
          arquivo,
        )
      },
    )
  }
  function base64ParaArquivo(
    base64: string,
    nome: string,
    tipo: string,
  ): File {
    const partes =
      base64.split(',')
    const dados = atob(
      partes[1],
    )
    const bytes =
      new Uint8Array(
        dados.length,
      )
    for (
      let i = 0;
      i < dados.length;
      i++
    ) {
      bytes[i] =
        dados.charCodeAt(i)
    }
    return new File(
      [bytes],
      nome,
      {
        type:
          tipo ||
          'image/jpeg',
      },
    )
  }
  async function salvarFormulario(
    fotosAtuais?: {
      foto1?: {
        base64: string
        nome: string
        tipo: string
      } | null
      foto2?: {
        base64: string
        nome: string
        tipo: string
      } | null
    } | null,
  ) {
    if (
      !restauracaoConcluida.current
    ) {
      return
    }
    try {
      const dados: DadosSalvos = {
        tipoEntrada,
        placa,
        modelo,
        frota,
        tiposPeca,
        descricaoPeca,
        cliente,
        telefone,
        observacao,
        foto1Base64:
          fotosAtuais?.foto1?.base64 ??
          (foto1 &&
          foto1.startsWith('data:')
            ? foto1
            : null),
        foto1Nome:
          fotosAtuais?.foto1?.nome ??
          arquivoFoto1?.name ??
          null,
        foto1Tipo:
          fotosAtuais?.foto1?.tipo ??
          arquivoFoto1?.type ??
          null,
        foto2Base64:
          fotosAtuais?.foto2?.base64 ??
          (foto2 &&
          foto2.startsWith('data:')
            ? foto2
            : null),
        foto2Nome:
          fotosAtuais?.foto2?.nome ??
          arquivoFoto2?.name ??
          null,
        foto2Tipo:
          fotosAtuais?.foto2?.tipo ??
          arquivoFoto2?.type ??
          null,
      }
      const existeAlgumDado =
        dados.placa.trim() ||
        dados.modelo.trim() ||
        dados.frota.trim() ||
        dados.tiposPeca.length > 0 ||
        dados.descricaoPeca.trim() ||
        dados.cliente.trim() ||
        dados.telefone.trim() ||
        dados.observacao.trim() ||
        dados.foto1Base64 ||
        dados.foto2Base64
      if (!existeAlgumDado) {
        localStorage.removeItem(
          STORAGE_KEY,
        )
        return
      }
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(dados),
      )
    } catch (error) {
      console.error(
        'ERRO AO SALVAR FORMULÁRIO:',
        error,
      )
    }
  }
  useEffect(() => {
    async function restaurarFormulario() {
      try {
        const salvo =
          localStorage.getItem(
            STORAGE_KEY,
          )
        if (!salvo) {
          restauracaoConcluida.current =
            true
          return
        }
        const dados =
          JSON.parse(
            salvo,
          ) as Partial<DadosSalvos>
        if (dados.tipoEntrada) {
          setTipoEntrada(
            dados.tipoEntrada,
          )
        }
        setPlaca(dados.placa || '')
        setModelo(dados.modelo || '')
        setFrota(dados.frota || '')
        setTiposPeca(
          Array.isArray(
            dados.tiposPeca,
          )
            ? dados.tiposPeca
            : [],
        )
        setDescricaoPeca(
          dados.descricaoPeca ||
            '',
        )
        setCliente(
          dados.cliente || '',
        )
        setTelefone(
          dados.telefone || '',
        )
        setObservacao(
          dados.observacao ||
            '',
        )
        if (dados.foto1Base64) {
          setFoto1(
            dados.foto1Base64,
          )
          if (
            dados.foto1Nome &&
            dados.foto1Tipo
          ) {
            setArquivoFoto1(
              base64ParaArquivo(
                dados.foto1Base64,
                dados.foto1Nome,
                dados.foto1Tipo,
              ),
            )
          }
        }
        if (dados.foto2Base64) {
          setFoto2(
            dados.foto2Base64,
          )
          if (
            dados.foto2Nome &&
            dados.foto2Tipo
          ) {
            setArquivoFoto2(
              base64ParaArquivo(
                dados.foto2Base64,
                dados.foto2Nome,
                dados.foto2Tipo,
              ),
            )
          }
        }
        if (
          dados.placa &&
          dados.placa.length === 7
        ) {
          ultimaPlacaConsultada.current =
            dados.placa
        }
      } catch (error) {
        console.error(
          'ERRO AO RESTAURAR FORMULÁRIO:',
          error,
        )
        localStorage.removeItem(
          STORAGE_KEY,
        )
      } finally {
        restauracaoConcluida.current =
          true
      }
    }
    void restaurarFormulario()
  }, [])
  useEffect(() => {
    if (
      !restauracaoConcluida.current
    ) {
      return
    }
    const timer =
      window.setTimeout(() => {
        void salvarFormulario()
      }, 300)
    return () => {
      window.clearTimeout(timer)
    }
  }, [
    tipoEntrada,
    placa,
    modelo,
    frota,
    tiposPeca,
    descricaoPeca,
    cliente,
    telefone,
    observacao,
    foto1,
    arquivoFoto1,
    foto2,
    arquivoFoto2,
  ])
  function abrirCamera1() {
    if (enviando) {
      return
    }
    cameraInput1Ref.current?.click()
  }
  function abrirCamera2() {
    if (enviando) {
      return
    }
    cameraInput2Ref.current?.click()
  }
  function abrirGaleria1() {
    if (enviando) {
      return
    }
    galleryInput1Ref.current?.click()
  }
  function abrirGaleria2() {
    if (enviando) {
      return
    }
    galleryInput2Ref.current?.click()
  }
  async function selecionarFoto1(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const arquivo =
      event.target.files?.[0]
    if (!arquivo) {
      return
    }
    try {
      const base64 =
        await arquivoParaBase64(
          arquivo,
        )
      setArquivoFoto1(
        arquivo,
      )
      setFoto1(base64)
      await salvarFormulario({
        foto1: {
          base64,
          nome: arquivo.name,
          tipo:
            arquivo.type ||
            'image/jpeg',
        },
      })
    } catch (error) {
      console.error(
        'ERRO FOTO 1:',
        error,
      )
      alert(
        'Não foi possível salvar a primeira foto.',
      )
    }
    if (
      cameraInput1Ref.current
    ) {
      cameraInput1Ref.current.value =
        ''
    }
    if (
      galleryInput1Ref.current
    ) {
      galleryInput1Ref.current.value =
        ''
    }
  }
  async function selecionarFoto2(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const arquivo =
      event.target.files?.[0]
    if (!arquivo) {
      return
    }
    try {
      const base64 =
        await arquivoParaBase64(
          arquivo,
        )
      setArquivoFoto2(
        arquivo,
      )
      setFoto2(base64)
      await salvarFormulario({
        foto2: {
          base64,
          nome: arquivo.name,
          tipo:
            arquivo.type ||
            'image/jpeg',
        },
      })
    } catch (error) {
      console.error(
        'ERRO FOTO 2:',
        error,
      )
      alert(
        'Não foi possível salvar a segunda foto.',
      )
    }
    if (
      cameraInput2Ref.current
    ) {
      cameraInput2Ref.current.value =
        ''
    }
    if (
      galleryInput2Ref.current
    ) {
      galleryInput2Ref.current.value =
        ''
    }
  }
  async function consultarPlaca(
    placaDigitada: string,
  ) {
    const placaLimpa =
      placaDigitada
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
    if (placaLimpa.length !== 7) {
      return
    }
    if (
      ultimaPlacaConsultada.current ===
      placaLimpa
    ) {
      return
    }
    ultimaPlacaConsultada.current =
      placaLimpa
    setConsultandoPlaca(true)
    try {
      const {
        data,
        error,
      } = await supabase
        .from('entradas_veiculos')
        .select(
          `
          id,
          placa,
          modelo,
          frota,
          cliente_nome,
          telefone
        `,
        )
        .eq('placa', placaLimpa)
        .order('criado_em', {
          ascending: false,
        })
        .limit(1)
        .maybeSingle()
      if (error) {
        console.error(
          'ERRO AO CONSULTAR PLACA:',
          error,
        )
        return
      }
      if (!data) {
        return
      }
setVeiculoEncontrado(
        data as VeiculoEncontrado,
      )

      setMostrarVeiculoEncontrado(true)
    } catch (error) {
      console.error(
        'ERRO GERAL PLACA:',
        error,
      )
    } finally {
      setConsultandoPlaca(false)
    }
  }

  function alterarPlaca(valor: string) {
    const placaFormatada =
      valor
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 7)

    setPlaca(placaFormatada)

    if (placaFormatada.length < 7) {
      ultimaPlacaConsultada.current =
        ''

      setVeiculoEncontrado(null)

      setMostrarVeiculoEncontrado(false)

      return
    }

    void consultarPlaca(
      placaFormatada,
    )
  }

  function usarCadastroEncontrado() {
    if (!veiculoEncontrado) {
      return
    }

    setPlaca(
      veiculoEncontrado.placa?.toUpperCase() ||
        '',
    )

    setModelo(
      veiculoEncontrado.modelo || '',
    )

    setFrota(
      veiculoEncontrado.frota || '',
    )

    setCliente(
      veiculoEncontrado.cliente_nome ||
        '',
    )

    setTelefone(
      veiculoEncontrado.telefone ||
        '',
    )

    setMostrarVeiculoEncontrado(false)
  }

  function cadastrarOutroVeiculo() {
    setMostrarVeiculoEncontrado(false)
  }

  function trocarTipoEntrada(
    tipo: TipoEntrada,
  ) {
    setTipoEntrada(tipo)

    if (tipo === 'veiculo') {
      setTiposPeca([])
      setDescricaoPeca('')
    }

    if (tipo === 'peca') {
      setPlaca('')
      setFrota('')

      ultimaPlacaConsultada.current =
        ''

      setVeiculoEncontrado(null)
      setMostrarVeiculoEncontrado(false)
    }
  }

  function alternarTipoPeca(
    tipo: TipoPeca,
  ) {
    setTiposPeca(atual => {
      if (atual.includes(tipo)) {
        return atual.filter(
          item => item !== tipo,
        )
      }

      return [...atual, tipo]
    })
  }

  function limparFormulario() {
    setFoto1(null)
    setArquivoFoto1(null)

    setFoto2(null)
    setArquivoFoto2(null)

    setPlaca('')
    setModelo('')
    setFrota('')

    setTiposPeca([])

    setDescricaoPeca('')

    setCliente('')
    setTelefone('')

    setObservacao('')

    setTipoEntrada('veiculo')

    ultimaPlacaConsultada.current =
      ''

    setVeiculoEncontrado(null)
    setMostrarVeiculoEncontrado(false)

    localStorage.removeItem(
      STORAGE_KEY,
    )

    if (
      cameraInput1Ref.current
    ) {
      cameraInput1Ref.current.value =
        ''
    }

    if (
      cameraInput2Ref.current
    ) {
      cameraInput2Ref.current.value =
        ''
    }
  }

  function nomeTipoPeca(
    tipo: TipoPeca,
  ) {
    switch (tipo) {
      case 'bomba':
        return 'BOMBA'

      case 'bico':
        return 'BICO'

      case 'turbina':
        return 'TURBINA'

      case 'outro':
        return 'OUTRO'

      default:
        return tipo
    }
  }

  async function enviar() {
    if (!funcionario) {
      alert(
        'Identifique o funcionário antes de registrar a entrada.',
      )

      return
    }

    if (!arquivoFoto1) {
      alert(
        tipoEntrada === 'veiculo'
          ? 'Tire a primeira foto da frente do veículo com a placa.'
          : 'Tire uma foto da peça antes de enviar.',
      )

      return
    }

    if (
      tipoEntrada === 'veiculo' &&
      !arquivoFoto2
    ) {
      alert(
        'Tire a segunda foto da lateral do veículo, mostrando o modelo.',
      )

      return
    }

    if (
      tipoEntrada === 'veiculo'
    ) {
      if (!placa.trim()) {
        alert(
          'Digite a placa do veículo.',
        )

        return
      }

      if (!modelo.trim()) {
        alert(
          'Digite o modelo do veículo.',
        )

        return
      }
    }

    if (tipoEntrada === 'peca') {
      if (tiposPeca.length === 0) {
        alert(
          'Selecione pelo menos um tipo de peça.',
        )

        return
      }

      if (!descricaoPeca.trim()) {
        alert(
          'Digite a descrição da peça.',
        )

        return
      }

      if (!modelo.trim()) {
        alert(
          'Digite o modelo do veículo onde a peça está aplicada.',
        )

        return
      }
    }

    if (!cliente.trim()) {
      alert(
        'Digite o nome do cliente.',
      )

      return
    }

    setEnviando(true)

    try {
      const extensao1 =
        arquivoFoto1.name
          .split('.')
          .pop()
          ?.toLowerCase() ||
        'jpg'

      const nomeArquivo1 =
        `${tipoEntrada}_frente_${Date.now()}.${extensao1}`

      const caminho1 =
        `entradas/${new Date().getFullYear()}/${nomeArquivo1}`

      const {
        error: erroFoto1,
      } = await supabase.storage
        .from('fotos-entrada')
        .upload(
          caminho1,
          arquivoFoto1,
          {
            contentType:
              arquivoFoto1.type ||
              'image/jpeg',
            upsert: false,
          },
        )

      if (erroFoto1) {
        throw erroFoto1
      }

      const {
        data: fotoPublica1,
      } = supabase.storage
        .from('fotos-entrada')
        .getPublicUrl(caminho1)

      let fotoPublica2:
        string | null = null

      if (
        tipoEntrada === 'veiculo' &&
        arquivoFoto2
      ) {
        const extensao2 =
          arquivoFoto2.name
            .split('.')
            .pop()
            ?.toLowerCase() ||
          'jpg'

        const nomeArquivo2 =
          `${tipoEntrada}_lateral_${Date.now()}.${extensao2}`

        const caminho2 =
          `entradas/${new Date().getFullYear()}/${nomeArquivo2}`

        const {
          error: erroFoto2,
        } = await supabase.storage
          .from('fotos-entrada')
          .upload(
            caminho2,
            arquivoFoto2,
            {
              contentType:
                arquivoFoto2.type ||
                'image/jpeg',
              upsert: false,
            },
          )

        if (erroFoto2) {
          throw erroFoto2
        }

        const {
          data: fotoPublica2Data,
        } = supabase.storage
          .from('fotos-entrada')
          .getPublicUrl(caminho2)

        fotoPublica2 =
          fotoPublica2Data.publicUrl
      }

      const dadosEntrada = {
        empresa_id:
          funcionario.empresa_id ||
          '128d621e-4ee5-4f65-9790-0328a3658230',

        funcionario_id:
          funcionario.id,

        tipo_entrada:
          tipoEntrada,

        placa: placa.trim()
          ? placa.trim().toUpperCase()
          : null,

        modelo:
          modelo.trim() || null,

        frota:
          frota.trim()
            ? frota.trim()
            : null,

        tipo_peca:
          tipoEntrada === 'peca'
            ? tiposPeca
                .map(nomeTipoPeca)
                .join(', ')
            : null,

        tipos_peca:
          tipoEntrada === 'peca'
            ? tiposPeca
            : [],

        descricao_peca:
          tipoEntrada === 'peca'
            ? descricaoPeca.trim()
            : null,

        cliente_nome:
          cliente.trim(),

        telefone:
          telefone.trim() || null,

        observacao:
          observacao.trim() ||
          null,

        foto_url:
          fotoPublica1.publicUrl,

        foto_url_2:
          fotoPublica2,
      }

      const {
        data: entradaCriada,
        error: erroEntrada,
      } = await supabase
        .from('entradas_veiculos')
        .insert(dadosEntrada)
        .select('id')
        .single()

      if (erroEntrada) {
        throw erroEntrada
      }

      // =====================================================
      // O.S. AUTOMÁTICA PARA TÉCNICO COM COMISSÃO
      // =====================================================
      // Somente entrada de veículo.
      // A RPC usa o funcionario_id da entrada para preencher
      // automaticamente o responsavel_id da O.S.
      // A própria RPC também impede O.S. duplicada.
      if (
        tipoEntrada === 'veiculo' &&
        funcionario.usa_comissao &&
        entradaCriada?.id
      ) {
        const {
          data: ordemServicoId,
          error: erroCriacaoOS,
        } = await supabase.rpc(
          'criar_os_da_entrada_autenticada',
          {
            p_entrada_id:
              entradaCriada.id,
          },
        )

        if (erroCriacaoOS) {
          console.error(
            'ERRO AO CRIAR O.S. AUTOMÁTICA:',
            erroCriacaoOS,
          )

          alert(
            'A entrada foi registrada, mas não foi possível criar a O.S. automaticamente.\n\nAvise o responsável do painel antes de fazer uma nova entrada.',
          )

          limparFormulario()
          setTelaPrincipal('entrada')

          return
        }

        alert(
          `Entrada do veículo registrada!\n\nResponsável: ${funcionario.nome}\nO.S. criada automaticamente.`,
        )

        limparFormulario()

        // Leva o técnico diretamente para Minhas O.S.
        setTelaPrincipal('ordens')

        console.log(
          'O.S. criada automaticamente:',
          ordemServicoId,
        )

        return
      }

      // Fluxo normal para peça e para funcionários sem comissão.
      alert(
        tipoEntrada === 'veiculo'
          ? `Entrada do veículo registrada!\n\nResponsável: ${funcionario.nome}`
          : `Entrada da peça registrada com sucesso!\n\nResponsável: ${funcionario.nome}`,
      )

      limparFormulario()

      setTelaPrincipal('entrada')
    } catch (error: any) {
      console.error(
        'ERRO AO REGISTRAR ENTRADA:',
        error,
      )

      alert(
        error?.message ||
          'Não foi possível registrar a entrada.',
      )
    } finally {
      setEnviando(false)
    }
  }

  function limparFormularioOSDireta() {
    setTipoNovaOS('veiculo')
    setNovaOSCliente('')
    setNovaOSTelefone('')
    setNovaOSPlaca('')
    setNovaOSModelo('')
    setNovaOSAno('')
    setNovaOSTipoPeca('')
    setNovaOSDescricaoPeca('')
    setNovaOSDescricaoServico('')
    setNovaOSObservacoes('')
    setNovaOSLinhasServico([criarLinhaServico()])
    setNovaOSLinhasPecas([criarLinhaServico()])
  }

  function atualizarLinhaNovaOS(tipo: 'servico' | 'peca', index: number, campo: 'descricao' | 'quantidade' | 'valor', valor: string) {
    const setter = tipo === 'servico' ? setNovaOSLinhasServico : setNovaOSLinhasPecas
    setter(anterior => {
      const novas = [...anterior]
      novas[index] = { ...novas[index], [campo]: valor }
      return novas
    })
  }

  function adicionarLinhaNovaOS(tipo: 'servico' | 'peca') {
    const setter = tipo === 'servico' ? setNovaOSLinhasServico : setNovaOSLinhasPecas
    setter(anterior => [...anterior, criarLinhaServico()])
  }

  function removerLinhaNovaOS(tipo: 'servico' | 'peca', index: number) {
    const setter = tipo === 'servico' ? setNovaOSLinhasServico : setNovaOSLinhasPecas
    setter(anterior => anterior.filter((_, i) => i !== index))
  }
  async function criarOSDireta() {
    if (!funcionario?.pode_criar_os || criandoOSDireta) return


    const todasAsLinhas = [
      ...novaOSLinhasServico.map(linha => ({ tipo: 'servico' as const, linha })),
      ...novaOSLinhasPecas.map(linha => ({ tipo: 'peca' as const, linha })),
    ]
    const linhasSemDescricao = todasAsLinhas.filter(item =>
      !item.linha.descricao.trim() && item.linha.valor.trim() !== ''
    )
    if (linhasSemDescricao.length > 0) return alert('Preencha a descrição dos itens que você começou a informar.')

    const itensOS = todasAsLinhas
      .filter(item => item.linha.descricao.trim())
      .map((item, index) => ({
        tipo: item.tipo,
        descricao: item.linha.descricao.trim(),
        quantidade: item.linha.quantidade.trim() ? converterNumero(item.linha.quantidade) : 1,
        valor_unitario: converterNumero(item.linha.valor),
        ordem: index + 1,
      }))


    if (itensOS.some(item => !Number.isFinite(item.quantidade) || item.quantidade <= 0)) return alert('A quantidade de cada item deve ser maior que zero.')
    if (itensOS.some(item => !Number.isFinite(item.valor_unitario) || item.valor_unitario < 0)) return alert('O valor dos itens não pode ser negativo.')
    setCriandoOSDireta(true)
    try {
      const { data, error } = await supabase.rpc('criar_os_direta_com_itens_pwa', {
        p_codigo: funcionario.codigo_acesso,
        p_tipo: tipoNovaOS,
        p_cliente_nome: novaOSCliente.trim(),
        p_telefone: novaOSTelefone.trim() || null,
        p_placa: tipoNovaOS === 'veiculo' ? novaOSPlaca.trim().toUpperCase() : null,
        p_modelo: novaOSModelo.trim() || null,
        p_ano: tipoNovaOS === 'veiculo' && novaOSAno.trim() ? Number.parseInt(novaOSAno, 10) : null,
        p_tipo_peca: tipoNovaOS === 'peca' && novaOSTipoPeca ? novaOSTipoPeca : null,
        p_descricao_peca: tipoNovaOS === 'peca' ? novaOSDescricaoPeca.trim() : null,
        p_descricao_servico: novaOSDescricaoServico.trim(),
        p_observacoes: novaOSObservacoes.trim() || null,
        p_itens: itensOS,
      })
      if (error) throw error
      console.log('O.S. direta criada:', data)
      alert('O.S. criada com sucesso! Ela já está disponível no painel, aguardando a atribuição de um técnico.')
      limparFormularioOSDireta()
      setTelaPrincipal('ordens')
    } catch (error: any) {
      console.error('ERRO AO CRIAR O.S. DIRETA:', error)
      alert(error?.message || 'Não foi possível criar a O.S. direta.')
    } finally {
      setCriandoOSDireta(false)
    }
  }

  if (!funcionario) {
    return (
      <main className="login-page">
        <section
          className="login-card"
          style={{
            maxWidth: '420px',
            width: '100%',
          }}
        >
          <div className="login-brand">
            <div className="login-logo">
              DC
            </div>

            <h1>
              DIESEL
              <span>CENTER</span>
            </h1>

            <p>
              {verificandoSessao
                ? 'Verificando sessão segura'
                : 'Acesso do funcionário'}
            </p>
          </div>

          <div
            style={{
              marginBottom: '20px',
              padding: '14px 16px',
              border: '1px solid #383838',
              borderLeft: '4px solid #d71920',
              borderRadius: '10px',
              background: '#151515',
              color: '#dddddd',
              fontSize: '14px',
              lineHeight: 1.5,
            }}
          >
            Informe seu código de funcionário. Marcelo (004), Rodrigo (008) e Talisson (009) também precisam da senha individual.
          </div>

          <div className="form-group">
            <label htmlFor="codigoFuncionario">
              CÓDIGO DO FUNCIONÁRIO
            </label>
            <input
              id="codigoFuncionario"
              type="text"
              inputMode="numeric"
              maxLength={3}
              autoComplete="username"
              value={codigoFuncionario}
              onChange={event => {
                const valor = event.target.value.replace(/\D/g, '').slice(0, 3)
                setCodigoFuncionario(valor)
                setSenhaFuncionario('')
                setErroFuncionario('')
              }}
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  if (CODIGOS_COM_SENHA[codigoFuncionario]) {
                    document.getElementById('senhaFuncionario')?.focus()
                  } else {
                    void entrarComoFuncionario(codigoFuncionario)
                  }
                }
              }}
              placeholder="Ex.: 004"
              autoFocus
            />
            <small>Digite os 3 números do seu código.</small>
          </div>

          {CODIGOS_COM_SENHA[codigoFuncionario] && (
            <div className="form-group">
              <label htmlFor="senhaFuncionario">SENHA INDIVIDUAL</label>
              <input
                id="senhaFuncionario"
                type="password"
                autoComplete="current-password"
                value={senhaFuncionario}
                onChange={event => {
                  setSenhaFuncionario(event.target.value)
                  setErroFuncionario('')
                }}
                onKeyDown={event => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    void entrarComoFuncionario()
                  }
                }}
                placeholder="Digite sua senha"
              />
            </div>
          )}

          {erroFuncionario && (
            <div
              className="login-error"
              style={{
                marginBottom: '14px',
              }}
            >
              {erroFuncionario}
            </div>
          )}

          <button
            type="button"
            className="login-button"
            onClick={() => void entrarComoFuncionario()}
            disabled={buscandoFuncionario || verificandoSessao}
          >
            {verificandoSessao
              ? 'VERIFICANDO...'
              : buscandoFuncionario
                ? 'ENTRANDO...'
                : 'ENTRAR'}
          </button>
        </section>
      </main>
    )
  }

  return (
    <>
      <style>
        {`html,
          body,
          #root {
            width: 100%;
            max-width: 100%;
            margin: 0;
            padding: 0;
            overflow-x: hidden !important;
          }

          *,
          *::before,
          *::after {
            box-sizing: border-box;
          }

          .mastertec-os-servicos {
            width: 100%;
            max-width: 100%;
            overflow: hidden;
          }

          .mastertec-os-cabecalho {
            display: grid;
            grid-template-columns: minmax(0, 1fr) 80px 120px;
            gap: 8px;
            width: 100%;
            max-width: 100%;
          }

          .mastertec-os-linha {
            display: grid;
            grid-template-columns: minmax(0, 1fr) 80px 120px;
            gap: 8px;
            width: 100%;
            max-width: 100%;
          }

          .mastertec-os-linha input {
            width: 100%;
            max-width: 100%;
            min-width: 0;
          }

          .mastertec-label-mobile {
            display: none;
          }

          .mastertec-info-compacta-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 7px 14px;
            width: 100%;
            max-width: 100%;
          }

          @media (max-width: 600px) {
            .mastertec-os-cabecalho {
              grid-template-columns: minmax(0, 1fr) 70px 100px;
              gap: 6px;
            }

            .mastertec-os-linha {
              grid-template-columns: minmax(0, 1fr) 70px 100px;
              gap: 6px;
            }

            .mastertec-info-compacta-grid {
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 6px 10px;
            }
          }

          @media (max-width: 430px) {
            .mastertec-os-cabecalho {
              grid-template-columns: minmax(0, 1fr) 66px 94px;
              gap: 5px;
            }

            .mastertec-os-linha {
              grid-template-columns: minmax(0, 1fr) 66px 94px;
              gap: 5px;
            }

            .mastertec-info-compacta-grid {
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 6px 8px;
            }
          }

          @media (max-width: 380px) {
            .mastertec-os-cabecalho {
              display: none;
            }

            .mastertec-os-linha {
              display: grid;
              grid-template-columns: minmax(0, 1fr) minmax(75px, 90px);
              gap: 8px;
              padding: 10px;
              border: 1px solid #333;
              border-radius: 10px;
              background: #101010;
              width: 100%;
              max-width: 100%;
            }

            .mastertec-os-linha input:first-child {
              grid-column: 1 / -1;
              width: 100%;
            }

            .mastertec-os-total-linha {
              display: block;
              grid-column: 1 / -1;
            }

            .mastertec-label-mobile {
              display: block;
              color: #777;
              font-size: 9px;
              font-weight: 800;
              margin-bottom: 4px;
            }

            .mastertec-mobile-field {
              min-width: 0;
            }

            .mastertec-info-compacta-grid {
              grid-template-columns: minmax(0, 1fr);
              gap: 6px;
            }
          }
        `}
      </style>

      <main className="app">
        <header className="header">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent:
                'space-between',
              gap: '12px',
              flexWrap: 'wrap',
              width: '100%',
              maxWidth: '100%',
            }}
          >
            <div
              style={{
                minWidth: 0,
              }}
            >
              <div className="logo">
                DIESEL
                <span>CENTER</span>
              </div>

              <div className="subtitle">
                Controle de Oficina
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems:
                  'center',
                gap: '8px',
                padding:
                  '8px 10px',
                border:
                  '1px solid #3b3b3b',
                borderRadius:
                  '10px',
                background:
                  '#151515',
                maxWidth: '100%',
              }}
            >
              <div
                style={{
                  color: '#fff',
                  fontSize: '13px',
                  fontWeight: 800,
                  overflow: 'hidden',
                  textOverflow:
                    'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                👤 {funcionario.nome}
              </div>

              <button
                type="button"
                onClick={
                  trocarFuncionario
                }
                disabled={enviando || criandoOSDireta}
                style={{
                  padding: '6px 8px',
                  border:
                    '1px solid #555',
                  borderRadius: '7px',
                  background:
                    '#222',
                  color: '#fff',
                  fontSize: '10px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                TROCAR
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns:
                '1fr 1fr',
              gap: '10px',
              marginTop: '16px',
              width: '100%',
              maxWidth: '100%',
            }}
          >
            {funcionario.pode_dar_entrada && (
<button
              type="button"
              onClick={() =>
                setTelaPrincipal(
                  'entrada',
                )
              }
              style={{
                width: '100%',
                minWidth: 0,
                padding: '12px 8px',
                border:
                  telaPrincipal ===
                  'entrada'
                    ? '2px solid #d71920'
                    : '1px solid #444',
                borderRadius: '10px',
                background:
                  telaPrincipal ===
                  'entrada'
                    ? 'rgba(215,25,32,0.16)'
                    : '#181818',
                color: '#fff',
                fontWeight: 900,
                cursor: 'pointer',
              }}
            >
              🚚 NOVA ENTRADA
            </button>
            )}

            {funcionario.pode_criar_os && (
            <button
              type="button"
              onClick={() => {
                setOrdemAberta(null)
                setTelaPrincipal('nova_os')
              }}
              style={{
                width: '100%',
                minWidth: 0,
                padding: '12px 8px',
                border: telaPrincipal === 'nova_os' ? '2px solid #d71920' : '1px solid #444',
                borderRadius: '10px',
                background: telaPrincipal === 'nova_os' ? 'rgba(215,25,32,0.16)' : '#181818',
                color: '#fff',
                fontWeight: 900,
                cursor: 'pointer',
              }}
            >
              🛠️ NOVA O.S.
            </button>
            )}

            {(funcionario.usa_comissao || funcionario.pode_criar_os || funcionario.pode_gerenciar_os) && (
            <button
              type="button"
              onClick={() =>
                setTelaPrincipal(
                  'ordens',
                )
              }
              style={{
                width: '100%',
                minWidth: 0,
                padding: '12px 8px',
                border:
                  telaPrincipal ===
                  'ordens'
                    ? '2px solid #2563eb'
                    : '1px solid #444',
                borderRadius: '10px',
                background:
                  telaPrincipal ===
                  'ordens'
                    ? 'rgba(37,99,235,0.16)'
                    : '#181818',
                color: '#fff',
                fontWeight: 900,
                cursor: 'pointer',
              }}
            >
              🛠️ MINHAS O.S.
            </button>
            )}

            {funcionario.usa_comissao && (
            <button
              type="button"
              onClick={() =>
                setTelaPrincipal(
                  'comissoes',
                )
              }
              style={{
                width: '100%',
                minWidth: 0,
                padding: '11px 8px',
                border:
                  telaPrincipal ===
                  'comissoes'
                    ? '2px solid #22c55e'
                    : '1px solid #444',
                borderRadius: '10px',
                background:
                  telaPrincipal ===
                  'comissoes'
                    ? 'rgba(34,197,94,0.14)'
                    : '#181818',
                color: '#fff',
                fontWeight: 900,
                cursor: 'pointer',
                gridColumn: '1 / -1',
              }}
            >
              💰 MINHAS COMISSÕES
            </button>
            )}
          </div>
        </header>

        {(funcionario.usa_comissao || funcionario.pode_criar_os || funcionario.pode_gerenciar_os) && telaPrincipal ===
          'ordens' && (
          <section
            className="card"
            style={{
              maxWidth: '700px',
              width: '100%',
              overflow: 'hidden',
            }}
          >
            {!ordemAberta ? (
              <>
                <div
                  style={{
                    display: 'flex',
                    alignItems:
                      'center',
                    justifyContent:
                      'space-between',
                    gap: '12px',
                    flexWrap: 'wrap',
                    marginBottom:
                      '18px',
                  }}
                >
                  <div
                    style={{
                      minWidth: 0,
                    }}
                  >
                    <h1
                      style={{
                        margin: 0,
                      }}
                    >
                      Minhas O.S.
                    </h1>

                    <p
                      className="description"
                      style={{
                        marginBottom: '4px',
                      }}
                    >
                      {funcionario.pode_gerenciar_os
                        ? 'Consulta e gestão das O.S. de toda a equipe.'
                        : <>O.S. criadas por você ou atribuídas a <strong style={{ color: '#fff' }}>{funcionario.nome}</strong></>}
                    </p>

                    {funcionario.pode_gerenciar_os && (
                      <div style={{ marginTop: '12px', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '7px', width: '100%' }}>
                        {([
                          ['todas', 'TODAS'],
                          ['criadas', 'CRIADAS POR MIM'],
                          ['tecnico', 'POR TÉCNICO'],
                          ['sem_tecnico', 'SEM TÉCNICO'],
                        ] as const).map(([valor, rotulo]) => (
                          <button
                            key={valor}
                            type="button"
                            onClick={() => {
                              setFiltroGerencialOS(valor)
                              if (valor !== 'tecnico') setTecnicoSelecionadoOS('')
                            }}
                            style={{
                              minHeight: '42px',
                              padding: '9px 7px',
                              border: filtroGerencialOS === valor ? '2px solid #e30613' : '1px solid #444',
                              borderRadius: '9px',
                              background: filtroGerencialOS === valor ? 'rgba(227,6,19,0.14)' : '#181818',
                              color: '#fff',
                              fontSize: '11px',
                              fontWeight: 900,
                              cursor: 'pointer',
                            }}
                          >
                            {rotulo}
                          </button>
                        ))}
                      </div>
                    )}

                    {funcionario.pode_gerenciar_os && filtroGerencialOS === 'tecnico' && (
                      <div style={{ marginTop: '9px', display: 'grid', gap: '6px', maxWidth: '100%' }}>
                        <label htmlFor="tecnico-filtro-os" style={{ color: '#aaa', fontSize: '10px', fontWeight: 900 }}>SELECIONE O TÉCNICO</label>
                        <select
                          id="tecnico-filtro-os"
                          value={tecnicoSelecionadoOS}
                          onChange={event => setTecnicoSelecionadoOS(event.target.value)}
                          style={{ width: '100%', minHeight: '44px', padding: '10px', border: '1px solid #444', borderRadius: '9px', background: '#181818', color: '#fff', fontWeight: 700 }}
                        >
                          <option value="">Escolha um técnico</option>
                          {tecnicosFiltroOS
                            .filter(tecnico => minhasOrdens.some(ordem => ordem.responsavel_id === tecnico.id))
                            .map(tecnico => (
                              <option key={tecnico.id} value={tecnico.id}>{tecnico.nome}</option>
                            ))}
                        </select>
                      </div>
                    )}

                    <div
                      style={{
                        marginTop: '10px',
                        display: funcionario.pode_gerenciar_os ? 'none' : 'grid',
                        gap: '6px',
                        maxWidth: '220px',
                      }}
                    >
                      <label
                        htmlFor="mes-os"
                        style={{
                          color: '#72dc7d',
                          fontSize: '10px',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                        }}
                      >
                        MÊS DAS O.S.
                      </label>

                      <input
                        id="mes-os"
                        type="month"
                        value={mesOS}
                        max={mesAtual}
                        onChange={event =>
                          setMesOS(event.target.value || mesAtual)
                        }
                        style={{
                          width: '100%',
                          minHeight: '40px',
                          boxSizing: 'border-box',
                          padding: '9px 10px',
                          border: '1px solid #3b3b3b',
                          borderRadius: '9px',
                          background: '#181818',
                          color: '#fff',
                          colorScheme: 'dark',
                          fontSize: '13px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      void carregarMinhasOrdens()
                    }
                    disabled={
                      carregandoOrdens
                    }
                    style={{
                      padding:
                        '10px 14px',
                      border:
                        '1px solid #444',
                      borderRadius:
                        '9px',
                      background:
                        '#202020',
                      color: '#fff',
                      fontWeight: 800,
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    {carregandoOrdens
                      ? 'Atualizando...'
                      : '↻ Atualizar'}
                  </button>
                </div>

                {erroOrdens && (
                  <div
                    style={{
                      padding: '12px',
                      marginBottom: '15px',
                      border:
                        '1px solid #7f1d1d',
                      borderRadius:
                        '9px',
                      background:
                        '#2a1010',
                      color:
                        '#ff7b7b',
                      fontSize: '13px',
                    }}
                  >
                    {erroOrdens}
                  </div>
                )}

                {carregandoOrdens ? (
                  <div
                    style={{
                      padding:
                        '50px 20px',
                      textAlign:
                        'center',
                      color: '#999',
                    }}
                  >
                    Carregando suas O.S....
                  </div>
                ) : ordensVisiveis.length ===
                  0 ? (
                  <div
                    style={{
                      padding:
                        '45px 20px',
                      textAlign:
                        'center',
                      border:
                        '1px dashed #444',
                      borderRadius:
                        '12px',
                      background:
                        '#111',
                    }}
                  >
                    <div
                      style={{
                        fontSize:
                          '42px',
                      }}
                    >
                      🛠️
                    </div>

                    <h3
                      style={{
                        color: '#fff',
                        marginBottom:
                          '6px',
                      }}
                    >
                      Nenhuma O.S. do mês atual
                    </h3>

                    <p
                      style={{
                        color: '#888',
                        margin: 0,
                      }}
                    >
                      O.S. em andamento continuam
                      aparecendo. O.S. encerradas de
                      meses anteriores ficam no histórico
                      de Minhas Comissões.
                    </p>
                  </div>
                ) : (
                  <div
                    style={{
                      display:
                        'grid',
                      gap: '10px',
                      width: '100%',
                    }}
                  >
                    {ordensVisiveis.map(
                      ordem => {
                        const encerrada =
                          statusOSFechada(
                            ordem.status,
                          )

                        return (
                          <button
                            key={
                              ordem.id
                            }
                            type="button"
                            onClick={() =>
                              void abrirMinhaOS(
                                ordem,
                              )
                            }
                            style={{
                              width: '100%',
                              minWidth: 0,
                              padding:
                                '16px',
                              textAlign:
                                'left',
                              border:
                                encerrada
                                  ? '1px solid #355534'
                                  : '1px solid #363636',
                              borderRadius:
                                '10px',
                              background:
                                '#121212',
                              color: '#fff',
                              cursor:
                                'pointer',
                              overflow:
                                'hidden',
                            }}
                          >
                            <div
                              style={{
                                display:
                                  'flex',
                                alignItems:
                                  'center',
                                justifyContent:
                                  'space-between',
                                gap: '10px',
                              }}
                            >
                              <div
                                style={{
                                  minWidth: 0,
                                  display: 'flex',
                                  alignItems: 'baseline',
                                  gap: '8px',
                                  flexWrap: 'wrap',
                                }}
                              >
                                <strong
                                  style={{
                                    fontSize:
                                      '17px',
                                  }}
                                >
                                  {ordem.numero
                                    ? `O.S. #${ordem.numero}`
                                    : 'O.S.'}
                                </strong>

                                {ordem.cliente_nome && (
                                  <span
                                    style={{
                                      color: '#f0f0f0',
                                      fontSize: '13px',
                                      fontWeight: 800,
                                      overflowWrap: 'anywhere',
                                    }}
                                  >
                                    {ordem.cliente_nome}
                                  </span>
                                )}
                              </div>

                              <span
                                style={{
                                  fontSize:
                                    '10px',
                                  fontWeight:
                                    900,
                                  padding:
                                    '5px 8px',
                                  borderRadius:
                                    '999px',
                                  background:
                                    encerrada
                                      ? '#16351a'
                                      : '#292929',
                                  color:
                                    encerrada
                                      ? '#70d77c'
                                      : '#aaa',
                                  whiteSpace:
                                    'nowrap',
                                  flexShrink:
                                    0,
                                }}
                              >
                                {encerrada
                                  ? 'ENCERRADA'
                                  : ordem.status === 'servico_finalizado'
                                    ? 'AGUARDANDO PAINEL'
                                    : 'EM ANDAMENTO'}
                              </span>
                            </div>

                            <div
                              style={{
                                marginTop:
                                  '6px',
                                color:
                                  '#aaa',
                                overflowWrap:
                                  'anywhere',
                              }}
                            >
                              {ordem.titulo}
                            </div>

                            {funcionario.pode_gerenciar_os && (
                              <div style={{ marginTop: '9px', color: '#bbb', fontSize: '11px', lineHeight: 1.5 }}>
                                <div><strong style={{ color: '#fff' }}>TÉCNICO:</strong> {ordem.responsavel_nome || 'SEM TÉCNICO ATRIBUÍDO'}</div>
                                <div><strong style={{ color: '#fff' }}>CRIADA POR:</strong> {ordem.criador_nome || 'NÃO IDENTIFICADO'}</div>
                              </div>
                            )}

                            {encerrada && !funcionario.pode_gerenciar_os && (
                              <div
                                style={{
                                  marginTop: '9px',
                                  display: 'flex',
                                  alignItems: 'flex-end',
                                  justifyContent: 'space-between',
                                  gap: '10px',
                                }}
                              >
                                <div
                                  style={{
                                    color: '#70d77c',
                                    fontSize: '10px',
                                    fontWeight: 700,
                                    lineHeight: 1.35,
                                    minWidth: 0,
                                  }}
                                >
                                  Toque para visualizar o histórico.
                                </div>

                                <div
                                  style={{
                                    flexShrink: 0,
                                    textAlign: 'right',
                                  }}
                                >
                                  <div
                                    style={{
                                      color: '#777',
                                      fontSize: '8px',
                                      fontWeight: 900,
                                      letterSpacing: 0.4,
                                    }}
                                  >
                                    COMISSÃO
                                  </div>

                                  <div
                                    style={{
                                      marginTop: '2px',
                                      color: '#74e889',
                                      fontSize: '13px',
                                      fontWeight: 900,
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    💰 {formatarMoeda(ordem.valor_comissao)}
                                  </div>
                                </div>
                              </div>
                            )}
                          </button>
                        )
                      },
                    )}
                  </div>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setOrdemAberta(null)
                    setEntradaDaOrdem(
                      null,
                    )
                    setTarefasOriginais(
                      [],
                    )
                  }}
                  style={{
                    marginBottom:
                      '16px',
                    border: 'none',
                    background:
                      'transparent',
                    color: '#60a5fa',
                    fontWeight: 800,
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  ← Voltar para minhas O.S.
                </button>

                {carregandoDetalhesOS ? (
                  <div
                    style={{
                      padding:
                        '50px 20px',
                      textAlign:
                        'center',
                      color: '#999',
                    }}
                  >
                    Carregando O.S....
                  </div>
                ) : (
                  <>
                    <div
                      style={{
                        width: '100%',
                        maxWidth:
                          '100%',
                        padding: '14px',
                        border:
                          '1px solid #383838',
                        borderRadius:
                          '12px',
                        background:
                          '#111',
                        marginBottom:
                          '16px',
                        overflow:
                          'hidden',
                      }}
                    >
                      <div
                        style={{
                          display:
                            'flex',
                          alignItems:
                            'center',
                          justifyContent:
                            'space-between',
                          gap: '10px',
                          flexWrap:
                            'wrap',
                        }}
                      >
                        <div
                          style={{
                            minWidth: 0,
                          }}
                        >
                          <div
                            style={{
                              color:
                                '#888',
                              fontSize:
                                '10px',
                              fontWeight:
                                800,
                            }}
                          >
                            ORDEM DE SERVIÇO
                          </div>

                          <div
                            style={{
                              marginTop: '4px',
                              display: 'flex',
                              alignItems: 'baseline',
                              gap: '9px',
                              flexWrap: 'wrap',
                            }}
                          >
                            <h2
                              style={{
                                margin: 0,
                                color: '#fff',
                                overflowWrap: 'anywhere',
                              }}
                            >
                              {ordemAberta.numero
                                ? `O.S. #${ordemAberta.numero}`
                                : 'O.S.'}
                            </h2>

                            {ordemAberta.cliente_nome && (
                              <span
                                style={{
                                  color: '#f0f0f0',
                                  fontSize: '14px',
                                  fontWeight: 800,
                                  overflowWrap: 'anywhere',
                                }}
                              >
                                {ordemAberta.cliente_nome}
                              </span>
                            )}
                          </div>
                        </div>

                        {ordemAberta.status === 'servico_finalizado' && (
                          <div
                            style={{
                              padding:
                                '7px 10px',
                              border:
                                '1px solid #5d4a1d',
                              borderRadius:
                                '999px',
                              background:
                                '#2a2110',
                              color:
                                '#f5cc73',
                              fontSize:
                                '10px',
                              fontWeight:
                                900,
                              whiteSpace:
                                'nowrap',
                            }}
                          >
                            🕒 AGUARDANDO PAINEL
                          </div>
                        )}

                        {statusOSFechada(
                          ordemAberta.status,
                        ) && (
                          <div
                            style={{
                              padding:
                                '7px 10px',
                              border:
                                '1px solid #315f36',
                              borderRadius:
                                '999px',
                              background:
                                '#153519',
                              color:
                                '#72dc7d',
                              fontSize:
                                '10px',
                              fontWeight:
                                900,
                              whiteSpace:
                                'nowrap',
                            }}
                          >
                            ✅ O.S. ENCERRADA
                          </div>
                        )}
                      </div>

                      {/* CABEÇALHO COMPACTO */}

                      <div
                        className="mastertec-info-compacta-grid"
                        style={{
                          marginTop:
                            '12px',
                          padding:
                            '10px',
                          border:
                            '1px solid #303030',
                          borderRadius:
                            '9px',
                          background:
                            '#101010',
                        }}
                      >
                        <InfoCompacta
                          label="CLIENTE"
                          valor={
                            entradaDaOrdem?.cliente_nome ||
                            ''
                          }
                        />

                        <InfoCompacta
                          label="TELEFONE"
                          valor={
                            entradaDaOrdem?.telefone ||
                            ''
                          }
                        />

                        <InfoCompacta
                          label="VEÍCULO"
                          valor={
                            entradaDaOrdem?.modelo ||
                            ''
                          }
                        />

                        <InfoCompacta
                          label="PLACA"
                          valor={
                            entradaDaOrdem?.placa ||
                            ''
                          }
                        />

                        <InfoCompacta
                          label="ANO"
                          valor={
                            entradaDaOrdem?.ano
                              ? String(
                                  entradaDaOrdem.ano,
                                )
                              : ''
                          }
                        />

                        <InfoCompacta
                          label="FROTA"
                          valor={
                            entradaDaOrdem?.frota ||
                            ''
                          }
                        />

                        <div
                          style={{
                            gridColumn:
                              '1 / -1',
                          }}
                        >
                          <InfoCompacta
                            label="OBSERVAÇÃO"
                            valor={
                              entradaDaOrdem?.observacao ||
                              ''
                            }
                          />
                          {!ordemAberta.entrada_id && ordemAberta.descricao && (
                            <div style={{ marginTop: '8px' }}>
                              <InfoCompacta label="SOLICITAÇÃO" valor={ordemAberta.descricao} />
                            </div>
                          )}
                        </div>

                        <div
                          style={{
                            gridColumn:
                              '1 / -1',
                          }}
                        >
                          <InfoCompacta
                            label="ENTRADA"
                            valor={formatarDataHora(
                              entradaDaOrdem?.criado_em ||
                                ordemAberta.data_entrada,
                            )}
                          />
                        </div>
                      </div>
                    </div>

                    {!osEditavel && (
                      <div
                        style={{
                          marginBottom:
                            '16px',
                          padding:
                            '14px',
                          border:
                            '1px solid #315f36',
                          borderRadius:
                            '10px',
                          background:
                            '#122616',
                          color:
                            '#bcebc1',
                          fontSize:
                            '13px',
                          lineHeight:
                            1.5,
                        }}
                      >
                        <strong>
                          O.S. encerrada.
                        </strong>
                        <br />
                        Esta tela está em modo
                        somente visualização.
                        Para fazer alterações,
                        a O.S. precisa ser reaberta
                        pelo painel.
                      </div>
                    )}

                    <div
                      className="mastertec-os-servicos"
                      style={{
                        padding:
                          '18px',
                        border:
                          '1px solid #383838',
                        borderRadius:
                          '12px',
                        background:
                          '#151515',
                      }}
                    >
                      <h3
                        style={{
                          margin:
                            '0 0 15px',
                          color:
                            '#fff',
                        }}
                      >
                        SERVIÇOS E PEÇAS
                      </h3>

                      <div
                        style={{
                          padding: '14px',
                          border: '1px solid #303030',
                          borderRadius: '10px',
                          background: '#111',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '10px',
                            flexWrap: 'wrap',
                            marginBottom: '10px',
                          }}
                        >
                          <div>
                            <div
                              style={{
                                color: '#fff',
                                fontSize: '15px',
                                fontWeight: 900,
                              }}
                            >
                              🔧 SERVIÇOS
                            </div>
                            <div
                              style={{
                                color: '#777',
                                fontSize: '11px',
                                marginTop: '3px',
                              }}
                            >
                              Tudo que for mão de obra ou serviço.
                            </div>
                          </div>

                          <div
                            style={{
                              color: '#fff',
                              fontSize: '14px',
                              fontWeight: 900,
                            }}
                          >
                            {formatarMoedaNumero(totalServicos)}
                          </div>
                        </div>

                        <div className="mastertec-os-cabecalho">
                          <div style={{ color: '#777', fontSize: '10px', fontWeight: 800 }}>
                            DESCRIÇÃO DO SERVIÇO
                          </div>
                          <div style={{ color: '#777', fontSize: '10px', fontWeight: 800, textAlign: 'center' }}>
                            QTD.
                          </div>
                          <div style={{ color: '#777', fontSize: '10px', fontWeight: 800, textAlign: 'right' }}>
                            PREÇO
                          </div>
                        </div>

                        <div
                          style={{
                            display: 'grid',
                            gap: '8px',
                            marginTop: '6px',
                            width: '100%',
                          }}
                        >
                          {linhasServico.map((linha, index) => {
                            const quantidade = converterNumero(linha.quantidade) || 1
                            const valor = converterNumero(linha.valor)
                            const totalLinha = quantidade * valor

                            return (
                              <div
                                key={linha.id || `servico-${index}`}
                                className="mastertec-os-linha"
                              >
                                <div
                                  style={{
                                    position: 'relative',
                                    gridColumn: '1 / -1',
                                    width: '100%',
                                    minWidth: 0,
                                    zIndex:
                                      indiceServicoComSugestao === index
                                        ? 50
                                        : 1,
                                  }}
                                >
                                  <input
                                    type="text"
                                    value={linha.descricao}
                                    onFocus={() =>
                                      setIndiceServicoComSugestao(index)
                                    }
                                    onChange={event => {
                                      atualizarLinha(
                                        'servico',
                                        index,
                                        'descricao',
                                        event.target.value,
                                      )
                                      setIndiceServicoComSugestao(index)
                                    }}
                                    onKeyDown={event => {
                                      if (event.key === 'Escape') {
                                        setIndiceServicoComSugestao(null)
                                      }

                                      if (event.key === 'Enter') {
                                        const sugestoes = obterSugestoesServico(
                                          linha.descricao,
                                        )

                                        if (sugestoes.length > 0) {
                                          event.preventDefault()
                                          selecionarSugestaoServico(
                                            index,
                                            sugestoes[0],
                                          )
                                        }
                                      }
                                    }}
                                    onBlur={() => {
                                      window.setTimeout(() => {
                                        setIndiceServicoComSugestao(atual =>
                                          atual === index ? null : atual,
                                        )
                                      }, 180)
                                    }}
                                    placeholder={
                                      osEditavel
                                        ? 'Digite o serviço e escolha uma sugestão'
                                        : '-'
                                    }
                                    disabled={
                                      !osEditavel ||
                                      finalizandoOS
                                    }
                                    autoCorrect="off"
                                    spellCheck={false}
                                    autoCapitalize="sentences"
                                    style={{
                                      minWidth: 0,
                                      width: '100%',
                                      maxWidth: '100%',
                                      boxSizing: 'border-box',
                                    }}
                                  />

                                  {osEditavel &&
                                    !finalizandoOS &&
                                    indiceServicoComSugestao === index &&
                                    obterSugestoesServico(linha.descricao).length > 0 && (
                                      <div
                                        style={{
                                          position: 'absolute',
                                          top: 'calc(100% + 4px)',
                                          left: 0,
                                          right: 0,
                                          width: '100%',
                                          maxHeight: '230px',
                                          overflowY: 'auto',
                                          background: '#101010',
                                          border: '1px solid #3a3a3a',
                                          borderRadius: '10px',
                                          boxShadow: '0 12px 28px rgba(0,0,0,0.45)',
                                          padding: '5px',
                                        }}
                                      >
                                        {obterSugestoesServico(linha.descricao).map(
                                          sugestao => (
                                            <button
                                              key={sugestao}
                                              type="button"
                                              onMouseDown={event =>
                                                event.preventDefault()
                                              }
                                              onPointerDown={event => {
                                                event.preventDefault()
                                                selecionarSugestaoServico(
                                                  index,
                                                  sugestao,
                                                )
                                              }}
                                              style={{
                                                display: 'block',
                                                width: '100%',
                                                textAlign: 'left',
                                                border: '0',
                                                borderRadius: '8px',
                                                padding: '11px 12px',
                                                background: 'transparent',
                                                color: '#fff',
                                                cursor: 'pointer',
                                                fontSize: '13px',
                                                fontWeight: 700,
                                              }}
                                            >
                                              {sugestao}
                                            </button>
                                          ),
                                        )}
                                      </div>
                                    )}
                                </div>

                                <div className="mastertec-mobile-field" style={{ minWidth: 0 }}>
                                  <div className="mastertec-label-mobile">QUANTIDADE</div>
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    value={linha.quantidade}
                                    onChange={event =>
                                      atualizarLinha('servico', index, 'quantidade', event.target.value)
                                    }
                                    placeholder="1"
                                    disabled={!osEditavel || finalizandoOS}
                                    style={{ width: '100%', maxWidth: '100%', minWidth: 0, textAlign: 'center' }}
                                  />
                                </div>

                                <div className="mastertec-mobile-field" style={{ minWidth: 0 }}>
                                  <div className="mastertec-label-mobile">PREÇO</div>
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    value={linha.valor}
                                    onChange={event =>
                                      atualizarLinha('servico', index, 'valor', event.target.value)
                                    }
                                    placeholder="R$ 0,00"
                                    disabled={!osEditavel || finalizandoOS}
                                    style={{ width: '100%', maxWidth: '100%', minWidth: 0, textAlign: 'right' }}
                                  />
                                </div>

                                <div
                                  className="mastertec-os-total-linha"
                                  style={{ color: '#999', fontSize: '11px', fontWeight: 700, textAlign: 'right' }}
                                >
                                  Total: {formatarMoedaNumero(totalLinha)}
                                </div>
                              </div>
                            )
                          })}
                        </div>

                        {osEditavel && (
                          <button
                            type="button"
                            onClick={() => adicionarLinha('servico')}
                            disabled={finalizandoOS}
                            style={{
                              width: '100%',
                              marginTop: '12px',
                              padding: '12px',
                              border: '1px dashed #555',
                              borderRadius: '8px',
                              background: '#181818',
                              color: '#fff',
                              fontWeight: 800,
                              cursor: 'pointer',
                            }}
                          >
                            + ADICIONAR SERVIÇO
                          </button>
                        )}
                      </div>

                      <div
                        style={{
                          marginTop: '14px',
                          padding: '14px',
                          border: '1px solid #303030',
                          borderRadius: '10px',
                          background: '#111',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '10px',
                            flexWrap: 'wrap',
                            marginBottom: '10px',
                          }}
                        >
                          <div>
                            <div
                              style={{
                                color: '#fff',
                                fontSize: '15px',
                                fontWeight: 900,
                              }}
                            >
                              📦 PEÇAS / PRODUTOS
                            </div>
                            <div
                              style={{
                                color: '#777',
                                fontSize: '11px',
                                marginTop: '3px',
                              }}
                            >
                              Peças, produtos, materiais e combustíveis. Não geram comissão.
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => adicionarLinha('peca')}
                            disabled={!osEditavel || finalizandoOS}
                            style={{
                              border: '1px solid #555',
                              borderRadius: '8px',
                              background: '#1b1b1b',
                              color: '#fff',
                              padding: '10px 12px',
                              fontWeight: 800,
                              cursor: 'pointer',
                            }}
                          >
                            + ADICIONAR PEÇA
                          </button>
                        </div>

                        {linhasPecas.length === 0 ? (
                          <div
                            style={{
                              padding: '14px',
                              borderRadius: '8px',
                              background: '#171717',
                              color: '#777',
                              textAlign: 'center',
                              fontSize: '12px',
                            }}
                          >
                            Nenhuma peça ou produto lançado.
                          </div>
                        ) : (
                          <>
                            <div className="mastertec-os-cabecalho">
                              <div style={{ color: '#777', fontSize: '10px', fontWeight: 800 }}>
                                DESCRIÇÃO DA PEÇA / PRODUTO
                              </div>
                              <div style={{ color: '#777', fontSize: '10px', fontWeight: 800, textAlign: 'center' }}>
                                QTD.
                              </div>
                              <div style={{ color: '#777', fontSize: '10px', fontWeight: 800, textAlign: 'right' }}>
                                PREÇO
                              </div>
                            </div>

                            <div
                              style={{
                                display: 'grid',
                                gap: '8px',
                                marginTop: '6px',
                                width: '100%',
                              }}
                            >
                              {linhasPecas.map((linha, index) => {
                                const quantidade = converterNumero(linha.quantidade) || 1
                                const valor = converterNumero(linha.valor)
                                const totalLinha = quantidade * valor

                                return (
                                  <div
                                    key={linha.id || `peca-${index}`}
                                    className="mastertec-os-linha"
                                  >
                                    <input
                                      type="text"
                                      value={linha.descricao}
                                      onChange={event =>
                                        atualizarLinha('peca', index, 'descricao', event.target.value)
                                      }
                                      placeholder={osEditavel ? 'Descrição da peça / produto' : '-'}
                                      disabled={!osEditavel || finalizandoOS}
                                      autoCorrect="off"
                                      spellCheck={false}
                                      autoCapitalize="sentences"
                                      style={{ minWidth: 0, width: '100%', maxWidth: '100%' }}
                                    />

                                    <div className="mastertec-mobile-field" style={{ minWidth: 0 }}>
                                      <div className="mastertec-label-mobile">QUANTIDADE</div>
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        value={linha.quantidade}
                                        onChange={event =>
                                          atualizarLinha('peca', index, 'quantidade', event.target.value)
                                        }
                                        placeholder="1"
                                        disabled={!osEditavel || finalizandoOS}
                                        style={{ width: '100%', maxWidth: '100%', minWidth: 0, textAlign: 'center' }}
                                      />
                                    </div>

                                    <div className="mastertec-mobile-field" style={{ minWidth: 0 }}>
                                      <div className="mastertec-label-mobile">PREÇO</div>
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        value={linha.valor}
                                        onChange={event =>
                                          atualizarLinha('peca', index, 'valor', event.target.value)
                                        }
                                        placeholder="R$ 0,00"
                                        disabled={!osEditavel || finalizandoOS}
                                        style={{ width: '100%', maxWidth: '100%', minWidth: 0, textAlign: 'right' }}
                                      />
                                    </div>

                                    <div
                                      className="mastertec-os-total-linha"
                                      style={{ color: '#999', fontSize: '11px', fontWeight: 700, textAlign: 'right' }}
                                    >
                                      Total: {formatarMoedaNumero(totalLinha)}
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          </>
                        )}

                        <div
                          style={{
                            marginTop: '12px',
                            display: 'flex',
                            justifyContent: 'flex-end',
                            color: '#fff',
                            fontSize: '13px',
                            fontWeight: 900,
                          }}
                        >
                          TOTAL DE PEÇAS: {formatarMoedaNumero(totalPecas)}
                        </div>
                      </div>

                      <div
                        style={{
                          marginTop: '18px',
                          paddingTop: '15px',
                          borderTop: '1px solid #333',
                          display: 'grid',
                          gap: '8px',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            color: '#aaa',
                            fontSize: '13px',
                          }}
                        >
                          <span>TOTAL DE SERVIÇOS</span>
                          <strong>{formatarMoedaNumero(totalServicos)}</strong>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            color: '#aaa',
                            fontSize: '13px',
                          }}
                        >
                          <span>TOTAL DE PEÇAS</span>
                          <strong>{formatarMoedaNumero(totalPecas)}</strong>
                        </div>

                        {funcionario.pode_gerenciar_os && osEditavel && (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', color: '#fbbf24', fontSize: '13px', fontWeight: 800 }}>
                            <label htmlFor="desconto-gerencial-os">DESCONTO DA O.S. (%)</label>
                            <input
                              id="desconto-gerencial-os"
                              type="text"
                              inputMode="decimal"
                              value={percentualDescontoGerente}
                              onChange={event => setPercentualDescontoGerente(event.target.value)}
                              disabled={finalizandoOS}
                              style={{ width: '92px', minHeight: '40px', textAlign: 'right', padding: '8px', border: '1px solid #6b571d', borderRadius: '8px', background: '#17140d', color: '#fff', fontWeight: 900 }}
                            />
                          </div>
                        )}

                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            color: '#fff',
                            fontSize: '21px',
                            fontWeight: 900,
                          }}
                        >
                          <span>TOTAL DA O.S.</span>
                          <strong>
                            {osEditavel
                              ? formatarMoedaNumero(
                                  funcionario.pode_gerenciar_os
                                    ? totalOrdemAberta * (1 - Math.min(100, Math.max(0, converterNumero(percentualDescontoGerente))) / 100)
                                    : totalOrdemAberta,
                                )
                              : formatarMoeda(ordemAberta.valor_total ?? totalOrdemAberta)}
                          </strong>
                        </div>
                      </div>

                      {funcionario.pode_gerenciar_os ? (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '9px', marginTop: '18px' }}>
                          {osEditavel ? (
                            <>
                              <button type="button" onClick={() => void salvarOSGerenciada(false)} disabled={finalizandoOS} style={{ gridColumn: osEncerrada ? '1 / -1' : 'auto', minHeight: '50px', padding: '12px 8px', border: '1px solid #555', borderRadius: '10px', background: '#222', color: '#fff', fontWeight: 900, fontSize: '13px', cursor: 'pointer' }}>
                                {finalizandoOS ? 'SALVANDO...' : 'SALVAR ALTERAÇÕES'}
                              </button>
                              {osEncerrada ? (
                                <button type="button" onClick={() => void abrirMinhaOS(ordemAberta)} disabled={finalizandoOS} style={{ minHeight: '50px', padding: '12px 8px', border: '1px solid #555', borderRadius: '10px', background: '#333', color: '#fff', fontWeight: 900, fontSize: '13px', cursor: 'pointer' }}>
                                  CANCELAR EDIÇÃO
                                </button>
                              ) : (
                                <button type="button" onClick={() => void salvarOSGerenciada(true)} disabled={finalizandoOS} style={{ minHeight: '50px', padding: '12px 8px', border: 'none', borderRadius: '10px', background: '#16a34a', color: '#fff', fontWeight: 900, fontSize: '13px', cursor: 'pointer' }}>
                                  {finalizandoOS ? 'ENCERRANDO...' : 'SALVAR E ENCERRAR'}
                                </button>
                              )}
                            </>
                          ) : ordemAberta.status !== 'cancelada' ? (
                            <>
                              <button type="button" onClick={() => void reabrirOSGerenciada()} disabled={finalizandoOS} style={{ minHeight: '50px', padding: '12px 8px', border: '1px solid #e30613', borderRadius: '10px', background: 'rgba(227,6,19,0.14)', color: '#fff', fontWeight: 900, fontSize: '13px', cursor: 'pointer' }}>
                                {finalizandoOS ? 'REABRINDO...' : 'REABRIR O.S.'}
                              </button>
                              <button type="button" onClick={editarOSGerenciada} disabled={finalizandoOS} style={{ minHeight: '50px', padding: '12px 8px', border: '1px solid #555', borderRadius: '10px', background: '#222', color: '#fff', fontWeight: 900, fontSize: '13px', cursor: 'pointer' }}>
                                EDITAR O.S.
                              </button>
                            </>
                          ) : (
                            <div style={{ gridColumn: '1 / -1', padding: '12px', border: '1px solid #633', borderRadius: '9px', color: '#f99', fontSize: '12px', textAlign: 'center' }}>
                              O.S. cancelada. Não é possível editar ou reabrir por esta tela.
                            </div>
                          )}
                        </div>
                      ) : osEditavel && (
                        <button
                          type="button"
                          onClick={() =>
                            void (
                              ordemAberta.criado_por_id === funcionario.id &&
                              (!funcionario.usa_comissao || ordemAberta.responsavel_id !== funcionario.id)
                                ? salvarMinhaOSCriada()
                                : finalizarEnviarOS()
                            )
                          }
                          disabled={finalizandoOS}
                          style={{ width: '100%', maxWidth: '100%', marginTop: '18px', padding: '16px', border: 'none', borderRadius: '10px', background: '#16a34a', color: '#fff', fontWeight: 900, fontSize: '16px', cursor: 'pointer' }}
                        >
                          {finalizandoOS
                            ? 'SALVANDO...'
                            : ordemAberta.criado_por_id === funcionario.id &&
                              (!funcionario.usa_comissao || ordemAberta.responsavel_id !== funcionario.id)
                              ? 'SALVAR ALTERAÇÕES'
                              : ordemAberta.status === 'servico_finalizado'
                                ? 'ATUALIZAR E ENVIAR'
                                : 'FINALIZAR E ENVIAR'}
                        </button>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </section>
        )}

        {funcionario.usa_comissao && telaPrincipal ===
          'comissoes' && (
          <section
            className="card"
            style={{
              maxWidth: '700px',
              width: '100%',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
                marginBottom: '18px',
              }}
            >
              <div>
                <h1 style={{ margin: 0 }}>Minhas Comissões</h1>
                <p
                  className="description"
                  style={{ marginBottom: 0 }}
                >
                  Comissão das O.S. encerradas de {funcionario.nome}.
                </p>
              </div>

              <button
                type="button"
                onClick={() => void carregarMinhasOrdens()}
                disabled={carregandoOrdens}
                style={{
                  padding: '10px 14px',
                  border: '1px solid #444',
                  borderRadius: '9px',
                  background: '#202020',
                  color: '#fff',
                  fontWeight: 800,
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {carregandoOrdens ? 'Atualizando...' : '↻ Atualizar'}
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gap: '7px',
                marginBottom: '16px',
              }}
            >
              <label
                style={{
                  color: '#888',
                  fontSize: '10px',
                  fontWeight: 900,
                }}
              >
                MÊS
              </label>

              <input
                type="month"
                value={mesComissao}
                onChange={event => setMesComissao(event.target.value)}
                style={{
                  width: '100%',
                  minHeight: '42px',
                  boxSizing: 'border-box',
                  padding: '10px 12px',
                  border: '1px solid #3b3b3b',
                  borderRadius: '9px',
                  background: '#181818',
                  color: '#fff',
                  colorScheme: 'dark',
                }}
              />
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: '10px',
                marginBottom: '16px',
              }}
            >
              <div
                style={{
                  padding: '14px',
                  border: '1px solid #2f5f37',
                  borderRadius: '10px',
                  background: '#111a13',
                }}
              >
                <div
                  style={{
                    color: '#777',
                    fontSize: '9px',
                    fontWeight: 900,
                  }}
                >
                  COMISSÃO NO MÊS
                </div>

                <div
                  style={{
                    marginTop: '6px',
                    color: '#74e889',
                    fontSize: '24px',
                    fontWeight: 900,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {formatarMoeda(
                    resumoMinhasComissoes.totalComissao,
                  )}
                </div>
              </div>

              <div
                style={{
                  padding: '14px',
                  border: '1px solid #2e2e2e',
                  borderRadius: '10px',
                  background: '#111',
                }}
              >
                <div
                  style={{
                    color: '#777',
                    fontSize: '9px',
                    fontWeight: 900,
                  }}
                >
                  O.S. ENCERRADAS
                </div>

                <div
                  style={{
                    marginTop: '6px',
                    color: '#fff',
                    fontSize: '24px',
                    fontWeight: 900,
                  }}
                >
                  {resumoMinhasComissoes.ordens}
                </div>
              </div>
            </div>

            <div
              style={{
                padding: '14px',
                border: '1px solid #2e2e2e',
                borderRadius: '12px',
                background: '#111',
              }}
            >
              <div
                style={{
                  marginBottom: '12px',
                  color: '#fff',
                  fontSize: '12px',
                  fontWeight: 900,
                  letterSpacing: 0.5,
                }}
              >
                COMISSÕES POR CLIENTE
              </div>

              {resumoMinhasComissoes.clientes.length === 0 ? (
                <div
                  style={{
                    padding: '25px 10px',
                    textAlign: 'center',
                    color: '#777',
                    fontSize: '12px',
                  }}
                >
                  Nenhuma O.S. encerrada com comissão neste mês.
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gap: '8px',
                  }}
                >
                  {resumoMinhasComissoes.clientes.map(cliente => (
                    <div
                      key={cliente.nome}
                      style={{
                        padding: '12px',
                        border: '1px solid #292929',
                        borderRadius: '9px',
                        background: '#151515',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          justifyContent: 'space-between',
                          gap: '10px',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              color: '#fff',
                              fontSize: '13px',
                              fontWeight: 800,
                              overflowWrap: 'anywhere',
                            }}
                          >
                            {cliente.nome}
                          </div>

                          <div
                            style={{
                              marginTop: '4px',
                              color: '#777',
                              fontSize: '10px',
                            }}
                          >
                            {cliente.ordens} O.S. • Serviços {formatarMoeda(cliente.valorServicos)}
                          </div>
                        </div>

                        <div
                          style={{
                            flexShrink: 0,
                            textAlign: 'right',
                          }}
                        >
                          <div
                            style={{
                              color: '#777',
                              fontSize: '8px',
                              fontWeight: 900,
                            }}
                          >
                            COMISSÃO
                          </div>

                          <div
                            style={{
                              marginTop: '2px',
                              color: '#74e889',
                              fontSize: '15px',
                              fontWeight: 900,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {formatarMoeda(cliente.comissao)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {resumoMinhasComissoes.clientes.length > 0 && (
                <div
                  style={{
                    marginTop: '12px',
                    paddingTop: '12px',
                    borderTop: '1px solid #333',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <strong style={{ color: '#fff', fontSize: '12px' }}>TOTAL</strong>
                  <strong
                    style={{
                      color: '#74e889',
                      fontSize: '16px',
                    }}
                  >
                    {formatarMoeda(
                      resumoMinhasComissoes.totalComissao,
                    )}
                  </strong>
                </div>
              )}
            </div>
          </section>
        )}

        {funcionario.pode_criar_os && telaPrincipal === 'nova_os' && (
          <section className="card" style={{ maxWidth: '700px', width: '100%' }}>
            <h1>Nova Ordem de Serviço</h1>
            <p className="description">A O.S. será enviada diretamente ao painel, sem entrada e sem técnico responsável.</p>
            <div className="entry-type">
              <label className="entry-type-title">Tipo da O.S.</label>
              <div className="entry-type-options">
                <button type="button" className={tipoNovaOS === 'veiculo' ? 'entry-type-button active' : 'entry-type-button'} onClick={() => setTipoNovaOS('veiculo')} disabled={criandoOSDireta}>
                  <span className="entry-icon">🚗</span><span>Veículo</span><small>Caminhão, pickup etc.</small>
                </button>
                <button type="button" className={tipoNovaOS === 'peca' ? 'entry-type-button active' : 'entry-type-button'} onClick={() => setTipoNovaOS('peca')} disabled={criandoOSDireta}>
                  <span className="entry-icon">🔧</span><span>Peça avulsa</span><small>Bomba, bico, turbina etc.</small>
                </button>
              </div>
            </div>
            {tipoNovaOS === 'veiculo' ? (
              <>
                <div className="form-group"><label>PLACA</label><input type="text" value={novaOSPlaca} onChange={event => setNovaOSPlaca(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7))} maxLength={7} disabled={criandoOSDireta} placeholder="ABC1D23" autoCapitalize="characters" autoCorrect="off" spellCheck={false} /></div>
                <div className="form-group"><label>MODELO</label><input type="text" value={novaOSModelo} onChange={event => setNovaOSModelo(event.target.value)} disabled={criandoOSDireta} placeholder="Ex.: Volvo FH 540" /></div>
                <div className="form-group"><label>ANO</label><input type="number" value={novaOSAno} onChange={event => setNovaOSAno(event.target.value)} disabled={criandoOSDireta} min="1900" max="2100" placeholder="Ano do veículo" /></div>
              </>
            ) : (
              <>
                <div className="form-group"><label>TIPO DE PEÇA *</label><select value={novaOSTipoPeca} onChange={event => setNovaOSTipoPeca(event.target.value as TipoPeca | "")} disabled={criandoOSDireta}><option value="">Não informado</option><option value="bomba">Bomba</option><option value="bico">Bico</option><option value="turbina">Turbina</option><option value="outro">Outro</option></select></div>
                <div className="form-group"><label>DESCRIÇÃO / IDENTIFICAÇÃO DA PEÇA</label><textarea value={novaOSDescricaoPeca} onChange={event => setNovaOSDescricaoPeca(event.target.value)} rows={3} disabled={criandoOSDireta} placeholder="Ex.: Bomba Bosch CP4 + 6 bicos" /></div>
                <div className="form-group"><label>MODELO DE APLICAÇÃO</label><input type="text" value={novaOSModelo} onChange={event => setNovaOSModelo(event.target.value)} disabled={criandoOSDireta} placeholder="Ex.: Volvo FH 540" /></div>
              </>
            )}
            <div className="divider"><span>Dados do cliente</span></div>
            <div className="form-group"><label>NOME COMPLETO DO CLIENTE</label><input type="text" value={novaOSCliente} onChange={event => setNovaOSCliente(event.target.value)} disabled={criandoOSDireta} placeholder="Nome completo" autoCapitalize="words" /></div>
            <div className="form-group"><label>TELEFONE</label><input type="tel" value={novaOSTelefone} onChange={event => setNovaOSTelefone(event.target.value)} disabled={criandoOSDireta} placeholder="(00) 00000-0000" /></div>
            <div className="divider"><span>Serviço solicitado</span></div>
            <div className="form-group"><label>DESCRIÇÃO DO SERVIÇO</label><textarea value={novaOSDescricaoServico} onChange={event => setNovaOSDescricaoServico(event.target.value)} rows={4} disabled={criandoOSDireta} placeholder="Descreva o serviço solicitado pelo cliente..." /></div>
            <div className="divider"><span>ITENS DA O.S.</span></div>
            <datalist id="nova-os-sugestoes-servicos">
              <option value="Diagnóstico" />
              <option value="Diagnóstico eletrônico" />
              <option value="Reparar e regular bomba" />
              <option value="Reparar e regular bico" />
              <option value="Reparar e regular turbina" />
              <option value="Reparar e regular unidade" />
              <option value="Remoção e instalação de bomba" />
              <option value="Remoção e instalação de bico" />
              <option value="Remoção e instalação de turbina" />
              <option value="Remoção e instalação de unidade" />
              <option value="KM rodado" />
              <option value="Lavagem química" />
              <option value="Teste do intercooler" />
            </datalist>
            <datalist id="nova-os-sugestoes-pecas">
              <option value="Jogo de reparo" />
              <option value="Bombinha alimentadora" />
            </datalist>

            <div style={{ marginTop: 12, padding: 14, border: '1px solid #303030', borderRadius: 10, background: '#111' }}>
              <div style={{ color: '#fff', fontWeight: 900, marginBottom: 10 }}>SERVIÇOS</div>
              {novaOSLinhasServico.map((linha, index) => (
                <div key={`nova-os-servico-${index}`} style={{ padding: 10, marginBottom: 10, border: '1px solid #292929', borderRadius: 8 }}>
                  <div className="form-group">
                    <label>DESCRIÇÃO DO SERVIÇO</label>
                    <input type="text" list="nova-os-sugestoes-servicos" value={linha.descricao} onChange={event => atualizarLinhaNovaOS('servico', index, 'descricao', event.target.value)} disabled={criandoOSDireta} placeholder="Digite para buscar um serviço..." />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div className="form-group"><label>QUANTIDADE</label><input type="text" inputMode="decimal" value={linha.quantidade} onChange={event => atualizarLinhaNovaOS('servico', index, 'quantidade', event.target.value)} disabled={criandoOSDireta} placeholder="1" /></div>
                    <div className="form-group"><label>VALOR UNITÁRIO (R$)</label><input type="text" inputMode="decimal" value={linha.valor} onChange={event => atualizarLinhaNovaOS('servico', index, 'valor', event.target.value)} disabled={criandoOSDireta} placeholder="0,00" /></div>
                  </div>
                  <button type="button" onClick={() => removerLinhaNovaOS('servico', index)} disabled={criandoOSDireta} style={{ padding: '7px 10px', border: '1px solid #633', borderRadius: 7, background: '#241414', color: '#fff', fontWeight: 700 }}>REMOVER SERVIÇO</button>
                </div>
              ))}
              <button type="button" onClick={() => adicionarLinhaNovaOS('servico')} disabled={criandoOSDireta} style={{ width: '100%', padding: 11, border: '1px dashed #555', borderRadius: 8, background: '#181818', color: '#fff', fontWeight: 800 }}>+ ADICIONAR SERVIÇO</button>
            </div>

            <div style={{ marginTop: 12, padding: 14, border: '1px solid #303030', borderRadius: 10, background: '#111' }}>
              <div style={{ color: '#fff', fontWeight: 900, marginBottom: 10 }}>PEÇAS / PRODUTOS</div>
              {novaOSLinhasPecas.map((linha, index) => (
                <div key={`nova-os-peca-${index}`} style={{ padding: 10, marginBottom: 10, border: '1px solid #292929', borderRadius: 8 }}>
                  <div className="form-group">
                    <label>DESCRIÇÃO DA PEÇA / PRODUTO</label>
                    <input type="text" list="nova-os-sugestoes-pecas" value={linha.descricao} onChange={event => atualizarLinhaNovaOS('peca', index, 'descricao', event.target.value)} disabled={criandoOSDireta} placeholder="Digite para buscar uma peça..." />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div className="form-group"><label>QUANTIDADE</label><input type="text" inputMode="decimal" value={linha.quantidade} onChange={event => atualizarLinhaNovaOS('peca', index, 'quantidade', event.target.value)} disabled={criandoOSDireta} placeholder="1" /></div>
                    <div className="form-group"><label>VALOR UNITÁRIO (R$)</label><input type="text" inputMode="decimal" value={linha.valor} onChange={event => atualizarLinhaNovaOS('peca', index, 'valor', event.target.value)} disabled={criandoOSDireta} placeholder="0,00" /></div>
                  </div>
                  <button type="button" onClick={() => removerLinhaNovaOS('peca', index)} disabled={criandoOSDireta} style={{ padding: '7px 10px', border: '1px solid #633', borderRadius: 7, background: '#241414', color: '#fff', fontWeight: 700 }}>REMOVER PEÇA</button>
                </div>
              ))}
              <button type="button" onClick={() => adicionarLinhaNovaOS('peca')} disabled={criandoOSDireta} style={{ width: '100%', padding: 11, border: '1px dashed #555', borderRadius: 8, background: '#181818', color: '#fff', fontWeight: 800 }}>+ ADICIONAR PEÇA / PRODUTO</button>
            </div>
            <div className="form-group"><label>OBSERVAÇÕES</label><textarea value={novaOSObservacoes} onChange={event => setNovaOSObservacoes(event.target.value)} rows={3} disabled={criandoOSDireta} placeholder="Informações adicionais..." /></div>
            <button type="button" className="submit-button" onClick={() => void criarOSDireta()} disabled={criandoOSDireta}>{criandoOSDireta ? 'CRIANDO O.S...' : 'CRIAR O.S.'}</button>
          </section>
        )}

        {funcionario.pode_dar_entrada && telaPrincipal === 'entrada' && (
          <section className="card">
            <h1>
              Registro de Entrada
            </h1>

            <p className="description">
              Funcionário responsável:{' '}
              <strong
                style={{
                  color: '#fff',
                }}
              >
                {funcionario.nome}
              </strong>
            </p>

            <div className="entry-type">
              <label className="entry-type-title">
                O que está entrando?
              </label>

              <div className="entry-type-options">
                <button
                  type="button"
                  className={
                    tipoEntrada ===
                    'veiculo'
                      ? 'entry-type-button active'
                      : 'entry-type-button'
                  }
                  onClick={() =>
                    trocarTipoEntrada(
                      'veiculo',
                    )
                  }
                  disabled={enviando}
                >
                  <span className="entry-icon">
                    🚗
                  </span>

                  <span>Veículo</span>

                  <small>
                    Caminhão, pickup etc.
                  </small>
                </button>

                <button
                  type="button"
                  className={
                    tipoEntrada ===
                    'peca'
                      ? 'entry-type-button active'
                      : 'entry-type-button'
                  }
                  onClick={() =>
                    trocarTipoEntrada(
                      'peca',
                    )
                  }
                  disabled={enviando}
                >
                  <span className="entry-icon">
                    🔧
                  </span>

                  <span>Peça avulsa</span>

                  <small>
                    Bomba, bico, turbina etc.
                  </small>
                </button>
              </div>
            </div>

            <input
              ref={cameraInput1Ref}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={selecionarFoto1}
              hidden
            />

            <input
              ref={cameraInput2Ref}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={selecionarFoto2}
              hidden
            />

            <input
              ref={galleryInput1Ref}
              type="file"
              accept="image/*"
              onChange={selecionarFoto1}
              hidden
            />

            <input
              ref={galleryInput2Ref}
              type="file"
              accept="image/*"
              onChange={selecionarFoto2}
              hidden
            />

            {tipoEntrada ===
              'veiculo' && (
              <div
                style={{
                  display:
                    'grid',
                  gap: '14px',
                  width: '100%',
                  maxWidth: '100%',
                }}
              >
                <button
                  type="button"
                  className="camera-area camera-clickable"
                  onClick={abrirCamera1}
                  disabled={enviando}
                >
                  {foto1 ? (
                    <img
                      src={foto1}
                      alt="Frente do veículo"
                      className="plate-photo"
                    />
                  ) : (
                    <div className="camera-placeholder">
                      <span className="camera-icon">
                        📷
                      </span>

                      <strong>
                        FOTO 1 — FRENTE / PLACA
                      </strong>

                      <small>
                        Fotografe a frente do
                        veículo mostrando bem a
                        placa.
                      </small>
                    </div>
                  )}

                  {foto1 && (
                    <div className="camera-overlay">
                      📷 Toque para tirar outra
                    </div>
                  )}
                </button>

                <button
                  type="button"
                  onClick={abrirGaleria1}
                  disabled={enviando}
                  style={{
                    minHeight: '46px',
                    border: '1px solid #333',
                    borderRadius: '10px',
                    background: '#1a1a1a',
                    color: '#fff',
                    cursor: enviando
                      ? 'not-allowed'
                      : 'pointer',
                    fontWeight: 800,
                    fontSize: '14px',
                    marginTop: '-6px',
                  }}
                >
                  🖼️ ESCOLHER FOTO 1 DA GALERIA
                </button>

                <button
                  type="button"
                  className="camera-area camera-clickable"
                  onClick={abrirCamera2}
                  disabled={enviando}
                >
                  {foto2 ? (
                    <img
                      src={foto2}
                      alt="Lateral do veículo"
                      className="plate-photo"
                    />
                  ) : (
                    <div className="camera-placeholder">
                      <span className="camera-icon">
                        📷
                      </span>

                      <strong>
                        FOTO 2 — LATERAL / MODELO
                      </strong>

                      <small>
                        Fotografe a lateral do
                        veículo mostrando o modelo.
                      </small>
                    </div>
                  )}

                  {foto2 && (
                    <div className="camera-overlay">
                      📷 Toque para tirar outra
                    </div>
                  )}
                </button>

                <button
                  type="button"
                  onClick={abrirGaleria2}
                  disabled={enviando}
                  style={{
                    minHeight: '46px',
                    border: '1px solid #333',
                    borderRadius: '10px',
                    background: '#1a1a1a',
                    color: '#fff',
                    cursor: enviando
                      ? 'not-allowed'
                      : 'pointer',
                    fontWeight: 800,
                    fontSize: '14px',
                    marginTop: '-6px',
                  }}
                >
                  🖼️ ESCOLHER FOTO 2 DA GALERIA
                </button>
              </div>
            )}

            {tipoEntrada ===
              'peca' && (
              <>
                <button
                type="button"
                className="camera-area camera-clickable"
                onClick={abrirCamera1}
                disabled={enviando}
              >
                {foto1 ? (
                  <img
                    src={foto1}
                    alt="Foto da peça"
                    className="plate-photo"
                  />
                ) : (
                  <div className="camera-placeholder">
                    <span className="camera-icon">
                      📷
                    </span>

                    <strong>
                      Toque aqui para tirar a
                      foto
                    </strong>

                    <small>
                      Fotografe a peça
                    </small>
                  </div>
                )}

                {foto1 && (
                  <div className="camera-overlay">
                    📷 Toque para tirar outra foto
                  </div>
                )}
              </button>

                <button
                  type="button"
                  onClick={abrirGaleria1}
                  disabled={enviando}
                  style={{
                    width: '100%',
                    minHeight: '46px',
                    marginTop: '10px',
                    border: '1px solid #333',
                    borderRadius: '10px',
                    background: '#1a1a1a',
                    color: '#fff',
                    cursor: enviando
                      ? 'not-allowed'
                      : 'pointer',
                    fontWeight: 800,
                    fontSize: '14px',
                  }}
                >
                  🖼️ ESCOLHER FOTO DA GALERIA
                </button>
              </>
            )}

            {tipoEntrada ===
              'veiculo' && (
              <>
                <div className="form-group">
                  <label>PLACA *</label>

                  <input
                    type="text"
                    value={placa}
                    onChange={event =>
                      alterarPlaca(
                        event.target.value,
                      )
                    }
                    maxLength={7}
                    disabled={enviando}
                    placeholder="ABC1D23"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                  />

                  <small>
                    {consultandoPlaca
                      ? '🔎 Procurando veículo no cadastro...'
                      : 'Digite a placa completa para verificar o cadastro.'}
                  </small>
                </div>

                <div className="form-group">
                  <label>MODELO *</label>

                  <input
                    type="text"
                    value={modelo}
                    onChange={event =>
                      setModelo(
                        event.target.value,
                      )
                    }
                    disabled={enviando}
                    placeholder="Modelo do veículo"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </div>

                <div className="form-group">
                  <label>FROTA</label>

                  <input
                    type="text"
                    value={frota}
                    onChange={event =>
                      setFrota(
                        event.target.value,
                      )
                    }
                    disabled={enviando}
                    placeholder="Número da frota, se houver"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </div>
              </>
            )}

            {tipoEntrada ===
              'peca' && (
              <>
                <div className="divider">
                  <span>
                    Dados da peça
                  </span>
                </div>

                <div className="form-group">
                  <label>
                    QUAIS PEÇAS ESTÃO ENTRANDO? *
                  </label>

                  <div
                    style={{
                      display:
                        'grid',
                      gridTemplateColumns:
                        '1fr 1fr',
                      gap: '10px',
                      width: '100%',
                    }}
                  >
                    {(
                      [
                        [
                          'bomba',
                          '🔧',
                          'Bomba',
                        ],
                        [
                          'bico',
                          '🔩',
                          'Bico',
                        ],
                        [
                          'turbina',
                          '🌀',
                          'Turbina',
                        ],
                        [
                          'outro',
                          '⚙️',
                          'Outro',
                        ],
                      ] as [
                        TipoPeca,
                        string,
                        string,
                      ][]
                    ).map(
                      (
                        [
                          tipo,
                          icone,
                          nome,
                        ],
                      ) => {
                        const selecionado =
                          tiposPeca.includes(
                            tipo,
                          )

                        return (
                          <button
                            key={
                              tipo
                            }
                            type="button"
                            onClick={() =>
                              alternarTipoPeca(
                                tipo,
                              )
                            }
                            disabled={enviando}
                            style={{
                              padding:
                                '14px 10px',
                              border:
                                selecionado
                                  ? '2px solid #d71920'
                                  : '1px solid #444',
                              borderRadius:
                                '10px',
                              background:
                                selecionado
                                  ? 'rgba(215,25,32,0.16)'
                                  : '#181818',
                              color:
                                '#fff',
                              fontWeight:
                                800,
                            }}
                          >
                            {icone}{' '}
                            {nome}
                          </button>
                        )
                      },
                    )}
                  </div>
                </div>

                <div className="form-group">
                  <label>
                    MODELO DO VEÍCULO *
                  </label>

                  <input
                    type="text"
                    value={modelo}
                    onChange={event =>
                      setModelo(
                        event.target.value,
                      )
                    }
                    disabled={enviando}
                    placeholder="Ex.: Volvo FH 540"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </div>

                <div className="form-group">
                  <label>
                    PLACA DO VEÍCULO
                  </label>

                  <input
                    type="text"
                    value={placa}
                    onChange={event =>
                      alterarPlaca(
                        event.target.value,
                      )
                    }
                    maxLength={7}
                    disabled={enviando}
                    placeholder="ABC1D23 — opcional"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </div>

                <div className="form-group">
                  <label>FROTA</label>

                  <input
                    type="text"
                    value={frota}
                    onChange={event =>
                      setFrota(
                        event.target.value,
                      )
                    }
                    disabled={enviando}
                    placeholder="Número da frota"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </div>

                <div className="form-group">
                  <label>
                    DESCRIÇÃO / IDENTIFICAÇÃO DA PEÇA *
                  </label>

                  <textarea
                    value={descricaoPeca}
                    onChange={event =>
                      setDescricaoPeca(
                        event.target.value,
                      )
                    }
                    rows={3}
                    disabled={enviando}
                    placeholder="Ex.: Bomba Bosch CP4 + 6 bicos"
                    autoCorrect="off"
                    spellCheck={false}
                    autoCapitalize="sentences"
                  />
                </div>
              </>
            )}

            <div className="divider">
              <span>
                Dados do cliente
              </span>
            </div>

            <div className="form-group">
              <label>
                NOME COMPLETO DO CLIENTE *
              </label>

              <input
                type="text"
                value={cliente}
                onChange={event =>
                  setCliente(
                    event.target.value,
                  )
                }
                disabled={enviando}
                placeholder="Nome completo"
                autoCorrect="off"
                spellCheck={false}
                autoCapitalize="words"
              />
            </div>

            <div className="form-group">
              <label>TELEFONE</label>

              <input
                type="tel"
                value={telefone}
                onChange={event =>
                  setTelefone(
                    event.target.value,
                  )
                }
                disabled={enviando}
                placeholder="(00) 00000-0000"
              />
            </div>

            <div className="form-group">
              <label>OBSERVAÇÃO</label>

              <textarea
                value={observacao}
                onChange={event =>
                  setObservacao(
                    event.target.value,
                  )
                }
                rows={4}
                disabled={enviando}
                placeholder="Detalhes importantes da entrada..."
                autoCorrect="off"
                spellCheck={false}
              />
            </div>

            <button
              type="button"
              className="submit-button"
              onClick={() =>
                void enviar()
              }
              disabled={enviando}
            >
              {enviando
                ? 'ENVIANDO...'
                : 'ENVIAR ENTRADA'}
            </button>
          </section>
        )}

        {mostrarVeiculoEncontrado &&
          veiculoEncontrado && (
            <div
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 9999,
                display: 'flex',
                alignItems:
                  'center',
                justifyContent:
                  'center',
                padding: '20px',
                background:
                  'rgba(0,0,0,0.78)',
              }}
            >
              <div
                style={{
                  width: '100%',
                  maxWidth:
                    '440px',
                  padding: '24px',
                  border:
                    '1px solid #444',
                  borderTop:
                    '4px solid #d71920',
                  borderRadius:
                    '16px',
                  background:
                    '#1b1b1b',
                  overflow:
                    'hidden',
                }}
              >
                <div
                  style={{
                    textAlign:
                      'center',
                    marginBottom:
                      '20px',
                  }}
                >
                  <div
                    style={{
                      fontSize:
                        '42px',
                    }}
                  >
                    🚗
                  </div>

                  <h2
                    style={{
                      color:
                        '#fff',
                      margin:
                        0,
                    }}
                  >
                    VEÍCULO ENCONTRADO
                  </h2>
                </div>

                <CampoOS
                  label="PLACA"
                  valor={
                    veiculoEncontrado.placa ||
                    ''
                  }
                />

                <CampoOS
                  label="MODELO"
                  valor={
                    veiculoEncontrado.modelo ||
                    ''
                  }
                />

                <CampoOS
                  label="FROTA"
                  valor={
                    veiculoEncontrado.frota ||
                    ''
                  }
                />

                <CampoOS
                  label="CLIENTE"
                  valor={
                    veiculoEncontrado.cliente_nome ||
                    ''
                  }
                />

                <CampoOS
                  label="TELEFONE"
                  valor={
                    veiculoEncontrado.telefone ||
                    ''
                  }
                />

                <button
                  type="button"
                  onClick={
                    usarCadastroEncontrado
                  }
                  style={{
                    width: '100%',
                    marginTop:
                      '18px',
                    padding:
                      '14px',
                    border: 'none',
                    borderRadius:
                      '10px',
                    background:
                      '#d71920',
                    color: '#fff',
                    fontWeight:
                      900,
                  }}
                >
                  ✓ USAR ESTE CADASTRO
                </button>

                <button
                  type="button"
                  onClick={
                    cadastrarOutroVeiculo
                  }
                  style={{
                    width: '100%',
                    marginTop:
                      '10px',
                    padding:
                      '14px',
                    border:
                      '1px solid #555',
                    borderRadius:
                      '10px',
                    background:
                      '#292929',
                    color: '#fff',
                    fontWeight:
                      800,
                  }}
                >
                  NÃO, CADASTRAR OUTRO
                </button>
              </div>
            </div>
          )}
      </main>
    </>
  )
}

function InfoCompacta(
  props: {
    label: string
    valor: string
  },
) {
  return (
    <div
      style={{
        minWidth: 0,
        width: '100%',
        overflow: 'hidden',
        lineHeight: 1.35,
      }}
    >
      <span
        style={{
          color: '#777',
          fontSize: '9px',
          fontWeight: 900,
          marginRight: '5px',
        }}
      >
        {props.label}:
      </span>

      <span
        style={{
          color: '#fff',
          fontSize: '12px',
          fontWeight: 700,
          overflowWrap:
            'anywhere',
          wordBreak:
            'break-word',
        }}
      >
        {props.valor || '—'}
      </span>
    </div>
  )
}

function CampoOS(
  props: {
    label: string
    valor: string
  },
) {
  return (
    <div
      style={{
        padding:
          '11px 12px',
        marginBottom:
          '8px',
        background:
          '#101010',
        border:
          '1px solid #303030',
        borderRadius:
          '8px',
        width:
          '100%',
        maxWidth:
          '100%',
        overflow:
          'hidden',
      }}
    >
      <div
        style={{
          color:
            '#777',
          fontSize:
            '10px',
          fontWeight:
            800,
          marginBottom:
            '4px',
        }}
      >
        {props.label}
      </div>

      <div
        style={{
          color:
            '#fff',
          fontSize:
            '13px',
          fontWeight:
            700,
          overflowWrap:
            'anywhere',
          wordBreak:
            'break-word',
          minHeight:
            '16px',
        }}
      >
        {props.valor}
      </div>
    </div>
  )
}

export default App
