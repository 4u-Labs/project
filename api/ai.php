<?php
/**
 * ProjectClone - Backend de Inteligência Artificial (OpenAI gpt-4o-mini)
 * 1. Gerador de Cronogramas por Prompt (Prompt-to-Gantt)
 * 2. Auditor de Riscos e Gargalos do Cronograma
 * 3. Gerador de Relatório de Status Executivo (WhatsApp & E-mail)
 * 4. Otimizador de Prazos (Fast-Tracking & Crashing)
 */

header('Content-Type: application/json; charset=utf-8');
$_fouruOrigin = $_SERVER['HTTP_ORIGIN'] ?? ''; if ($_fouruOrigin !== '' && (in_array($_fouruOrigin, ['https://4u.ia.br','https://www.4u.ia.br'], true) || str_starts_with($_fouruOrigin, 'chrome-extension://') || str_starts_with($_fouruOrigin, 'http://localhost') || str_starts_with($_fouruOrigin, 'http://127.0.0.1'))) { header('Access-Control-Allow-Origin: ' . $_fouruOrigin); header('Vary: Origin'); }
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

require_once __DIR__ . '/../../api/groq_helper.php';

if (php_sapi_name() !== 'cli') {
    if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
        http_response_code(200);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['error' => 'Método não permitido. Utilize POST.']);
        exit;
    }
    office_groq_rate_limit(30);
}

if (php_sapi_name() !== 'cli' || basename(__FILE__) === basename($_SERVER['SCRIPT_FILENAME'] ?? '')) {
    $rawInput = file_get_contents('php://input');
    $data = json_decode($rawInput, true);

    if (!$data || !isset($data['action'])) {
        http_response_code(400);
        echo json_encode(['error' => 'Requisição inválida. Parâmetro "action" obrigatório.']);
        exit;
    }

    try {
        // Configuração da Chave da OpenAI (Carregamento seguro de .env ou chave do usuário)
        $serverKey = get_project_env_key();
        $apiKey = !empty($data['userApiKey']) ? trim($data['userApiKey']) : $serverKey;

        if (empty($apiKey)) {
            http_response_code(422);
            echo json_encode([
                'error' => 'Chave da OpenAI não configurada no servidor.',
                'code' => 'missing_api_key',
                'fallbackSuggested' => true
            ]);
            exit;
        }

        $action = $data['action'];

        switch ($action) {
            case 'generate':
                handleGenerateProject($data, $apiKey);
                break;

            case 'audit':
                handleAuditProject($data, $apiKey);
                break;

            case 'report':
                handleReportProject($data, $apiKey);
                break;

            case 'optimize':
                handleOptimizeProject($data, $apiKey);
                break;

            default:
                http_response_code(400);
                echo json_encode(['error' => 'Ação desconhecida: ' . htmlspecialchars($action)]);
                break;
        }
    } catch (Throwable $e) {
        $msg = $e->getMessage();
        // Usa 422 para erros de cota/faturamento/validacao de IA, evitando interceptacao HTML error_page 500 do Nginx
        $isUpstreamQuota = stripos($msg, 'credits remaining') !== false
            || stripos($msg, 'quota') !== false
            || stripos($msg, 'billing') !== false
            || stripos($msg, 'OpenAI API Error') !== false
            || stripos($msg, 'Por favor') !== false
            || stripos($msg, 'Nenhuma tarefa') !== false;
        http_response_code($isUpstreamQuota ? 422 : 400);
        echo json_encode([
            'error' => $msg,
            'code' => $isUpstreamQuota ? 'upstream_ai_unavailable' : 'ai_request_failed',
            'fallbackSuggested' => true
        ]);
    }
}

/**
 * Carrega a chave da Groq Cloud (office_groq.env)
 */
function get_project_env_key() {
    return office_get_groq_key();
}

/**
 * Chamada cURL à API Groq Cloud
 */
function callOpenAiChat($apiKey, $systemPrompt, $userPrompt, $jsonMode = true, $temperature = 0.3) {
    return office_groq_chat(
        [
            ['role' => 'system', 'content' => $systemPrompt],
            ['role' => 'user', 'content' => $userPrompt]
        ],
        (bool) $jsonMode,
        (float) $temperature,
        3500
    );
}

/**
 * Detecta se o idioma solicitado é inglês ou se o prompt/texto está em inglês
 */
function resolveProjectLanguage(string $text, string $requestedLang): string
{
    $req = strtolower(trim($requestedLang));
    if ($req === 'en') return 'en';
    if ($req === 'pt') return 'pt';
    
    // Pedido explícito na mensagem do usuário
    if (preg_match('/(em ingl[eê]s|in english|vers[aã]o em ingl[eê]s|english version|translate to english|schedule in english)/ui', $text)) {
        return 'en';
    }
    if (preg_match('/(em portugu[eê]s|in portuguese|vers[aã]o em portugu[eê]s)/ui', $text)) {
        return 'pt';
    }

    // Auto-detecção por padrões comuns em inglês
    if (preg_match('/\b(gantt|schedule|launch|relocation|development|app|milestone|project plan|wbs|sprint|scrum|kanban|software|construction)\b/i', $text)) {
        if (!preg_match('/\b(para|com|gerar|cronograma|obra|reforma|lançamento|tarefa)\b/i', $text)) {
            return 'en';
        }
    }
    return 'pt';
}

/**
 * 1. Gerador de Cronograma Completo por Prompt (Prompt-to-Gantt)
 */
function handleGenerateProject($data, $apiKey) {
    $prompt = trim($data['prompt'] ?? '');
    if (empty($prompt)) {
        throw new Exception('Por favor, informe a descrição do projeto.');
    }

    $lang = resolveProjectLanguage($prompt, trim($data['lang'] ?? ''));
    $startDate = !empty($data['startDate']) ? $data['startDate'] : date('Y-m-d');
    $defaultCurrency = ($lang === 'en') ? 'USD' : 'BRL';
    $currency = !empty($data['currency']) ? $data['currency'] : $defaultCurrency;
    $startYear = (int)substr($startDate, 0, 4);
    $maxYear = $startYear + 2;

    if ($lang === 'en') {
        $systemPrompt = "You are a Senior Project Schedule Engineer and PMI/PMP Certified Specialist.
Your mission is to generate a comprehensive, professional, and realistic Work Breakdown Structure (WBS / Gantt Schedule) in English for ProjectClone (MS Project compatible).

Project start date: {$startDate}.
Schedule base year: {$startYear} (All dates MUST fall strictly between {$startYear} and {$maxYear}).
Currency: {$currency}.

You MUST respond EXCLUSIVELY in strict JSON format with this structure:
{
  \"project\": {
    \"name\": \"Clear and professional project title\",
    \"startDate\": \"{$startDate}\",
    \"currency\": \"{$currency}\",
    \"showCriticalPath\": true,
    \"zoom\": \"week\"
  },
  \"resources\": [
    { \"id\": 1, \"name\": \"Project Manager\", \"role\": \"Management\", \"standardRate\": 120, \"type\": \"work\" },
    { \"id\": 2, \"name\": \"Lead Architect\", \"role\": \"Engineering\", \"standardRate\": 140, \"type\": \"work\" },
    { \"id\": 3, \"name\": \"Senior Developer\", \"role\": \"Technical\", \"standardRate\": 110, \"type\": \"work\" },
    { \"id\": 4, \"name\": \"QA Engineer\", \"role\": \"Quality\", \"standardRate\": 90, \"type\": \"work\" }
  ],
  \"tasks\": [
    {
      \"id\": 1,
      \"name\": \"1. INITIATION & REQUIREMENTS\",
      \"duration\": 10,
      \"start\": \"{$startDate}\",
      \"end\": \"YYYY-MM-DD\",
      \"progress\": 0,
      \"predecessors\": \"\",
      \"resourceIds\": [1],
      \"level\": 0,
      \"isSummary\": true,
      \"notes\": \"\"
    },
    {
      \"id\": 2,
      \"name\": \"Stakeholder interviews and scope definition\",
      \"duration\": 5,
      \"start\": \"{$startDate}\",
      \"end\": \"YYYY-MM-DD\",
      \"progress\": 0,
      \"predecessors\": \"\",
      \"resourceIds\": [1],
      \"level\": 1,
      \"isSummary\": false,
      \"notes\": \"\"
    },
    {
      \"id\": 3,
      \"name\": \"Milestone: Project Charter Approved\",
      \"duration\": 0,
      \"start\": \"YYYY-MM-DD\",
      \"end\": \"YYYY-MM-DD\",
      \"progress\": 0,
      \"predecessors\": \"2FS\",
      \"resourceIds\": [],
      \"level\": 1,
      \"milestone\": true,
      \"notes\": \"\"
    }
  ]
}

Crucial Rules:
1. Hierarchy: Major phases have level: 0 and isSummary: true. Subtasks have level: 1 or 2.
2. Each major phase must have logical subtasks and at least 1 milestone (milestone with duration: 0).
3. Predecessors must use MS Project notation (e.g. '2FS', '3SS', '4FS+2').
4. Realistic business-day durations.
5. Strict date calculation from {$startDate} within {$startYear} to {$maxYear}.
6. Create between 3 and 5 major phases, with 12 to 20 detailed tasks in total.
7. All task names, phases, milestones and resource titles MUST be in English.
8. Return ONLY valid JSON.";
        $userPrompt = "Generate project schedule for: \"{$prompt}\"\nStart Date: {$startDate}\nCurrency: {$currency}\nLanguage: English";
    } else {
        $systemPrompt = "Você é um Especialista Sênior em Gerenciamento de Projetos e Engenharia de Cronogramas certificado PMP/PMI.
Sua missão é criar uma Estrutura Analítica do Projeto (EAP / WBS) completa, profissional e realista para o software ProjectClone (compatível com MS Project).

A data de início do projeto deve ser: {$startDate}.
Ano base do cronograma: {$startYear} (Todas as datas devem ficar estritamente entre {$startYear} e {$maxYear}).
A moeda é: {$currency}.

Você DEVE responder EXCLUSIVAMENTE em formato JSON rigoroso com a seguinte estrutura:
{
  \"project\": {
    \"name\": \"Nome claro e profissional do projeto\",
    \"startDate\": \"{$startDate}\",
    \"currency\": \"{$currency}\",
    \"showCriticalPath\": true,
    \"zoom\": \"week\"
  },
  \"resources\": [
    { \"id\": 1, \"name\": \"Nome ou Cargo do Recurso\", \"role\": \"Especialidade\", \"standardRate\": 120, \"type\": \"work\" }
  ],
  \"tasks\": [
    {
      \"id\": 1,
      \"name\": \"1. FASE PRINCIPAL EM MAIÚSCULAS\",
      \"duration\": 10,
      \"start\": \"{$startDate}\",
      \"end\": \"YYYY-MM-DD\",
      \"progress\": 0,
      \"predecessors\": \"\",
      \"resourceIds\": [1],
      \"level\": 0,
      \"isSummary\": true,
      \"notes\": \"\"
    },
    {
      \"id\": 2,
      \"name\": \"Subtarefa específica e acionável\",
      \"duration\": 5,
      \"start\": \"{$startDate}\",
      \"end\": \"YYYY-MM-DD\",
      \"progress\": 0,
      \"predecessors\": \"\",
      \"resourceIds\": [1],
      \"level\": 1,
      \"isSummary\": false,
      \"notes\": \"\"
    },
    {
      \"id\": 3,
      \"name\": \"Marco: Entrega da Fase 1\",
      \"duration\": 0,
      \"start\": \"YYYY-MM-DD\",
      \"end\": \"YYYY-MM-DD\",
      \"progress\": 0,
      \"predecessors\": \"2FS\",
      \"resourceIds\": [],
      \"level\": 1,
      \"milestone\": true,
      \"notes\": \"\"
    }
  ]
}

Regras Cruciais:
1. Níveis hierárquicos: Fases principais têm level: 0 e isSummary: true. Subtarefas têm level: 1 ou level: 2.
2. Cada fase deve conter subtarefas lógicas e pelo menos 1 marco (milestone com duration: 0).
3. Predecessoras devem usar formato MS Project (Ex: '2FS', '3SS', '4FS+2'). Não crie dependências circulares.
4. Distribua prazos em dias úteis plausíveis para o escopo informado pelo usuário.
5. Coerência Rigorosa de Anos e Datas:
   - Todas as datas ('start' e 'end') devem ser calculadas sequencialmente a partir de {$startDate} respeitando a duração em dias úteis de cada atividade.
   - O ano deve pertencer estritamente ao período do projeto ({$startYear} a {$maxYear}). NUNCA gere anos incorretos ou no futuro distante como 2227.
6. Crie entre 3 e 6 fases principais, somando de 12 a 25 tarefas detalhadas no total para dar um cronograma rico e realista.
7. Associe os resourceIds correspondentes a cada atividade.
8. Retorne APENAS o JSON válido, sem comentários ou texto adicional.";
        $userPrompt = "Crie o cronograma para este projeto:\n\"{$prompt}\"\nData Início: {$startDate}\nMoeda: {$currency}";
    }

    $jsonContent = callOpenAiChat($apiKey, $systemPrompt, $userPrompt, true, 0.2);
    $parsed = json_decode($jsonContent, true);

    if (!$parsed || empty($parsed['tasks'])) {
        throw new Exception('A IA não gerou uma estrutura válida de tarefas. Tente novamente.');
    }

    echo json_encode([
        'success' => true,
        'data' => $parsed
    ]);
}

/**
 * 2. Auditor de Riscos, Gargalos e Saúde do Cronograma
 */
function handleAuditProject($data, $apiKey) {
    $project = $data['project'] ?? null;
    $tasks = $data['tasks'] ?? [];

    if (empty($tasks)) {
        throw new Exception('Nenhuma tarefa informada para auditoria.');
    }

    $summaryTasks = [];
    foreach ($tasks as $t) {
        $summaryTasks[] = [
            'id' => $t['id'],
            'wbs' => $t['wbs'] ?? '',
            'name' => $t['name'],
            'duration' => $t['duration'],
            'start' => $t['start'],
            'end' => $t['end'],
            'progress' => $t['progress'] ?? 0,
            'predecessors' => $t['predecessors'] ?? '',
            'isCritical' => !empty($t['isCritical']),
            'isSummary' => !empty($t['isSummary']),
            'milestone' => !empty($t['milestone'])
        ];
    }

    $systemPrompt = "Você é um Auditor Especialista Sênior em Gestão de Cronogramas e Análise de Riscos (PMI / PMP / DCMA 14-Point Assessment).
Analise o cronograma fornecido e gere um relatório técnico de auditoria em JSON no seguinte formato:
{
  \"healthScore\": 85,
  \"healthStatus\": \"Excelente\" ou \"Bom\" ou \"Atenção\" ou \"Crítico\",
  \"summary\": \"Resumo executivo da qualidade do cronograma em 2 a 3 frases\",
  \"strengths\": [
    \"Ponto forte 1 identificado no planejamento\",
    \"Ponto forte 2\"
  ],
  \"bottlenecks\": [
    {
      \"title\": \"Gargalo ou Risco Detectado\",
      \"severity\": \"alta\" ou \"media\" ou \"baixa\",
      \"affectedTasks\": [\"ID ou Nome da Tarefa\"],
      \"explanation\": \"Por que isso é um risco real de atraso ou estouro de custo?\",
      \"action\": \"O que o gerente de projetos deve fazer imediatamente para mitigar?\"
    }
  ],
  \"recommendations\": [
    \"Recomendação prática 1\",
    \"Recomendação prática 2\"
  ]
}

Analise com rigor:
- Tarefas soltas no tempo (sem predecessoras ou sucessoras).
- Caminho crítico muito extenso ou com folgas zeradas em cadeia.
- Tarefas muito longas (> 15 dias sem marcos intermediários).
- Prazos já vencidos com progresso menor que 100%.";

    $userPrompt = "Analise o seguinte projeto:\nNome: " . ($project['name'] ?? 'Projeto') . "\nTarefas:\n" . json_encode($summaryTasks, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);

    $jsonContent = callOpenAiChat($apiKey, $systemPrompt, $userPrompt, true, 0.2);
    $parsed = json_decode($jsonContent, true);

    echo json_encode([
        'success' => true,
        'audit' => $parsed
    ]);
}

/**
 * 3. Gerador de Relatório de Status Executivo (WhatsApp & E-mail)
 */
function handleReportProject($data, $apiKey) {
    $project = $data['project'] ?? null;
    $tasks = $data['tasks'] ?? [];

    $systemPrompt = "Você é um Gestor de Comunicação e Projetos executivo.
Com base nos dados atuais do projeto, gere um relatório de status semanal/periódico em JSON contendo:
{
  \"subject\": \"Assunto recomendado para o e-mail\",
  \"overallProgress\": \"XX%\",
  \"emailBody\": \"Texto formal, elegante e bem formatado em HTML simples (parágrafos e tópicos) para enviar à diretoria, investidores ou clientes\",
  \"whatsappBody\": \"Texto formatado para WhatsApp (usando negritos *palavra*, quebras de linha e emojis profissionais) pronto para copiar e colar em grupos da obra/projeto\",
  \"highlights\": [
    \"Conquista 1 da semana\",
    \"Conquista 2\"
  ],
  \"nextSteps\": [
    \"Meta prioritária 1 para a próxima semana\",
    \"Meta prioritária 2\"
  ],
  \"alerts\": [
    \"Alerta de atenção ou ponto de atenção\"
  ]
}";

    $userPrompt = "Dados do Projeto:\n" . json_encode([
        'project' => $project,
        'totalTasks' => count($tasks),
        'tasks' => array_slice($tasks, 0, 30) // amostra das principais
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);

    $jsonContent = callOpenAiChat($apiKey, $systemPrompt, $userPrompt, true, 0.3);
    $parsed = json_decode($jsonContent, true);

    echo json_encode([
        'success' => true,
        'report' => $parsed
    ]);
}

/**
 * 4. Otimizador de Prazos (Fast-Tracking & Crashing)
 */
function handleOptimizeProject($data, $apiKey) {
    $tasks = $data['tasks'] ?? [];

    $systemPrompt = "Você é um Engenheiro de Planejamento especialista em Compressão de Cronograma (Schedule Compression).
Analise o caminho crítico e sugira estratégias práticas de:
1. Fast-Tracking (Paralelização de tarefas que estavam em série, ex: transformando FS em SS com lag).
2. Crashing (Adição de recursos para reduzir duração nas atividades de menor custo).

Retorne em formato JSON:
{
  \"estimatedTimeSavedDays\": 12,
  \"strategies\": [
    {
      \"type\": \"Fast-Tracking\",
      \"taskName\": \"Nome da Tarefa\",
      \"currentLink\": \"3FS\",
      \"proposedLink\": \"3SS+2\",
      \"daysSaved\": 4,
      \"risk\": \"Baixo / Médio / Alto\",
      \"explanation\": \"Explicação prática\"
    }
  ],
  \"summary\": \"Resumo da otimização proposta\"
}";

    $criticalTasks = array_filter($tasks, function($t) {
        return !empty($t['isCritical']);
    });

    $userPrompt = "Tarefas no Caminho Crítico:\n" . json_encode(array_values($criticalTasks), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);

    $jsonContent = callOpenAiChat($apiKey, $systemPrompt, $userPrompt, true, 0.2);
    $parsed = json_decode($jsonContent, true);

    echo json_encode([
        'success' => true,
        'optimization' => $parsed
    ]);
}
