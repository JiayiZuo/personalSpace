// Values stored in records stay unchanged. This table translates presentation only.
const rows = `
个人空间|個人空間|Personal Space|Espace personnel|パーソナルスペース
今日|今日|Today|Aujourd’hui|今日
今天|今天|Today|Aujourd’hui|今日
已过去|已過去|Past|Passé|過去
未来|未來|Upcoming|À venir|今後
规划与日程|規劃與行程|Planning and calendar|Planification et agenda|計画と予定
攀岩|攀岩|Climbing|Escalade|クライミング
训练分析|訓練分析|Training analysis|Analyse d'entraînement|トレーニング分析
训练重点|訓練重點|Training focus|Objectif de séance|トレーニングの重点
前一晚睡眠（小时）|前一晚睡眠（小時）|Previous night's sleep (hours)|Sommeil de la veille (heures)|前夜の睡眠（時間）
训练前疲劳（0–10）|訓練前疲勞（0–10）|Pre-session fatigue (0–10)|Fatigue avant séance (0–10)|練習前の疲労（0–10）
训练中疼痛（0–10）|訓練中疼痛（0–10）|Pain during training (0–10)|Douleur pendant la séance (0–10)|練習中の痛み（0–10）
主要限制因素|主要限制因素|Main limiting factor|Facteur limitant principal|主な制限要因
训练量对比|訓練量對比|Training volume comparison|Comparaison de volume|トレーニング量の比較
当前周期|目前週期|Current period|Période actuelle|現在の期間
上一周期|上一週期|Previous period|Période précédente|前の期間
训练天数|訓練天數|Training days|Jours d'entraînement|トレーニング日数
训练重点分布|訓練重點分佈|Training focus distribution|Répartition des objectifs|トレーニング重点の分布
恢复与身体反馈|恢復與身體回饋|Recovery and physical feedback|Récupération et ressenti|回復と体調
分析与训练建议|分析與訓練建議|Analysis and suggestions|Analyse et suggestions|分析と練習の提案
最高完攀等级|最高完攀等級|Highest completed grade|Cotation maximale réussie|最高完登グレード
攀岩趋势|攀岩趨勢|Climbing trends|Tendances d’escalade|クライミングの推移
统计周期|統計週期|Time range|Période|集計期間
训练指标|訓練指標|Training metric|Indicateur d’entraînement|トレーニング指標
训练次数|訓練次數|Sessions|Séances|練習回数
尝试线路数|嘗試路線數|Routes attempted|Voies essayées|試したルート数
完攀线路数|完攀路線數|Routes sent|Voies réussies|完登ルート数
按等级记录完攀数|按等級記錄完攀數|Sends by grade|Réussites par cotation|グレード別の完登数
添加等级|新增等級|Add grade|Ajouter une cotation|グレードを追加
每日完攀率|每日完攀率|Daily send rate|Taux de réussite quotidien|日別完登率
填写等级明细后，完攀总数自动加总。|填寫等級明細後，完攀總數會自動加總。|Grade counts are added up automatically.|Les nombres par cotation sont additionnés automatiquement.|グレード別の本数を自動で合計します。
完攀总数|完攀總數|Total sends|Total des réussites|完登総数
按同日同等级合并：完攀数加未完成线路数得到分母。未分等级的完攀总数仅参与按日统计。|按同日同等級合併：完攀數加未完成路線數為分母。未分等級的完攀總數僅計入每日統計。|Combine by date and grade. Sends plus unfinished routes form the denominator. Ungraded totals are only used in daily results.|Regroupement par jour et cotation. Réussites et voies inachevées forment le dénominateur. Les totaux sans cotation servent au bilan quotidien.|同日・同グレードで集計し、完登数と未完登数の合計を分母にします。グレードなしの合計は日別集計だけに含めます。
请检查等级和数量：完攀数不能超过尝试数|請檢查等級和數量：完攀數不可超過嘗試數|Check grades and counts. Sends cannot exceed routes attempted.|Vérifiez les cotations et les quantités. Les réussites ne peuvent pas dépasser les voies essayées.|グレードと本数を確認してください。完登数は試した本数以下にしてください。
同一条线路多次尝试只计一条|同一路線多次嘗試只計一條|Count each route once, even with multiple attempts|Comptez chaque voie une seule fois, même après plusieurs essais|同じルートを複数回試しても1本と数えます
线路数须为非负整数，完攀线路数不能超过尝试线路数|路線數須為非負整數，完攀路線數不得超過嘗試路線數|Enter non-negative whole numbers. Sends cannot exceed routes attempted.|Saisissez des entiers positifs ou nuls. Les réussites ne peuvent pas dépasser les voies essayées.|0以上の整数を入力してください。完登数は試したルート数以下にしてください。
训练日志完攀统计|訓練日誌完攀統計|Session send totals|Réussites par séance|練習ログの完登集計
记录覆盖|記錄涵蓋|Sessions logged|Séances renseignées|記録済み練習
补填尝试线路数即可计算完攀率|補填嘗試路線數即可計算完攀率|Log attempted totals or route results to calculate send rate|Renseignez le total des voies essayées ou leurs résultats pour calculer le taux|試したルート数または結果を記録すると完登率を計算できます
暂无训练日志完攀数量|暫無訓練日誌完攀數量|No session send counts yet|Aucun nombre de réussites renseigné|完登数の記録がありません
同日同项目合并统计。已填尝试总数的训练优先用总数；其余用完攀数加未完成线路估算。|同日同項目合併統計。已填嘗試總數的訓練優先用總數，其餘用完攀數加未完成路線估算。|Results are grouped by day and discipline. Entered attempt totals take precedence; otherwise, estimates combine sends and unfinished routes.|Les résultats sont regroupés par jour et par discipline. Les totaux saisis priment. Sinon, le calcul combine réussites et voies non terminées.|日付・種目ごとに集計します。試した総数が入力済みなら優先し、なければ完登数と未完登ルートから推計します。
训练时长|訓練時長|Duration|Durée|練習時間
主观训练负荷|主觀訓練負荷|Session-RPE load|Charge sRPE|主観的トレーニング負荷
本周尚未结束|本週尚未結束|Current week in progress|Semaine en cours|今週は集計中
每周训练趋势|每週訓練趨勢|Weekly training trends|Tendances hebdomadaires|週間トレーニングの推移
本周期暂无训练日志|本週期暫無訓練日誌|No sessions in this period|Aucune séance sur cette période|期間内の練習記録はありません
缺数据|缺少資料|Missing data|Données manquantes|データなし
有效负荷记录|有效負荷記錄|Sessions with usable load data|Séances avec charge calculable|負荷を計算できる練習
每周最高完攀等级|每週最高完攀等級|Highest grade sent each week|Meilleure cotation réussie chaque semaine|週ごとの最高完登グレード
暂无完攀记录|暫無完攀記錄|No sends recorded|Aucune réussite consignée|完登記録はありません
仅标出有完攀记录的周；等级按顺序排列，间隔不代表等量提升。|僅標出有完攀記錄的週。等級依序排列，間距不代表等量提升。|Only weeks with recorded sends are marked. Grade order is shown; spacing does not measure equal gains.|Seules les semaines avec des réussites sont marquées. L’espacement ne mesure pas des gains égaux.|完登記録のある週のみ表示します。グレード間の間隔は向上幅を表しません。
完攀线路数 ÷ 有结果的记录线路数。样本越少，比例波动越大。|完攀路線數 ÷ 有結果的記錄路線數。樣本越少，比例波動越大。|Sent routes ÷ logged routes with a result. Small samples produce more variable rates.|Voies réussies ÷ voies consignées avec un résultat. Les petits échantillons donnent des taux plus variables.|完登ルート数 ÷ 結果を記録したルート数。件数が少ないほど割合は変動しやすくなります。
计算方法与参考研究|計算方法與參考研究|Methods and references|Méthodes et références|集計方法と参考文献
单次主观训练负荷 = 全程分钟数 × 整体主观强度（0–10），按周求和。缺少任一项的训练不计入负荷；斜纹表示该周只覆盖部分训练。该指标用于观察个人趋势。|單次主觀訓練負荷 = 全程分鐘數 × 整體主觀強度（0–10），按週加總。缺任一項不計入負荷，斜紋表示僅涵蓋部分訓練。此指標用於觀察個人趨勢。|Session load = duration in minutes × overall exertion (0–10), summed by week. Sessions with missing inputs are excluded. Stripes indicate partial coverage. Use this metric to track personal trends.|Charge de séance = durée en minutes × effort global (0–10), puis somme par semaine. Les séances incomplètes sont exclues. Les hachures signalent une couverture partielle. Cet indicateur décrit les tendances personnelles.|セッション負荷は全体の時間（分）×主観的運動強度（0～10）の週合計です。入力が不足する練習は除外し、斜線は一部の練習のみ集計した週を示します。個人の推移を確認する指標です。
完攀与首攀都计为成功。同一品级内已关联的同一条线路只计一次，未关联线路的尝试分别计数。抱石和难度分开统计。|完攀與首攀都計為成功。同一等級下已關聯的同一路線只計一次，未關聯的嘗試分別計數。抱石與難度分開統計。|Sends and first-try sends both count as success. Each linked route counts once per grade; unlinked entries count separately. Bouldering and route climbing are analyzed separately.|Les réussites, y compris au premier essai, sont comptées. Une voie liée ne compte qu’une fois par cotation. Les entrées non liées sont comptées séparément. Bloc et voie sont séparés.|完登と一撃を成功として扱います。関連付けた同じルートはグレードごとに一度だけ、未関連の記録は個別に数えます。ボルダリングとルートは別集計です。
学习|學習|Learning|Apprentissage|学習
灵感日记|靈感日記|Ideas and journal|Idées et journal|アイデアと日記
穿搭与美妆|穿搭與美妝|Style and beauty|Style et beauté|コーデと美容
数据复盘|資料回顧|Reports|Bilans|振り返り
用户搜索|使用者搜尋|Find people|Rechercher des personnes|ユーザー検索
个人资料|個人資料|Profile|Profil|プロフィール
设置|設定|Settings|Paramètres|設定
主题色|主題色|Theme color|Couleur du thème|テーマカラー
淡紫色|淡紫色|Lavender|Lavande|淡い紫
淡蓝色|淡藍色|Light blue|Bleu clair|淡い青
淡黄色|淡黃色|Light yellow|Jaune clair|淡い黄色
淡绿色|淡綠色|Light green|Vert clair|淡い緑
语言|語言|Language|Langue|言語
时区|時區|Time zone|Fuseau horaire|タイムゾーン
时区与语言|時區與語言|Time zone and language|Fuseau horaire et langue|タイムゾーンと言語
偏好设置已保存|偏好設定已儲存|Preferences saved|Préférences enregistrées|設定を保存しました
保存设置|儲存設定|Save settings|Enregistrer les paramètres|設定を保存
搜索记录|搜尋記錄|Search records|Rechercher des entrées|記録を検索
搜索结果|搜尋結果|Search results|Résultats de recherche|検索結果
主导航|主導覽|Main navigation|Navigation principale|メインナビゲーション
个人空间，编辑头像|個人空間，編輯頭像|Personal Space, edit avatar|Espace personnel, modifier l’avatar|パーソナルスペース、アバターを編集
退出登录|登出|Sign out|Se déconnecter|ログアウト
登录|登入|Sign in|Se connecter|ログイン
注册并登录|註冊並登入|Register and sign in|S’inscrire et se connecter|登録してログイン
创建账户|建立帳戶|Create account|Créer un compte|アカウント作成
新用户？注册|新使用者？註冊|New here? Register|Nouveau ? Inscrivez-vous|初めての方は登録
已有账户？登录|已有帳戶？登入|Already registered? Sign in|Déjà inscrit ? Connectez-vous|アカウントをお持ちの方はログイン
邮箱|電子郵件|Email|E-mail|メールアドレス
密码|密碼|Password|Mot de passe|パスワード
至少输入 12 个字符|至少輸入 12 個字元|Enter at least 12 characters|Saisissez au moins 12 caractères|12文字以上入力してください
安排日程，记录成长，也留一点地方给灵感。|安排行程，記錄成長，也留一點地方給靈感。|Plan your days, track your growth, and make room for ideas.|Planifiez vos journées, suivez vos progrès et gardez une place pour vos idées.|予定を立て、成長を記録し、アイデアの場所をつくりましょう。
＋ 新建|＋ 新增|＋ New|＋ Nouveau|＋ 新規
新建|新增|New|Créer|新規作成
保存|儲存|Save|Enregistrer|保存
取消|取消|Cancel|Annuler|キャンセル
确认|確認|Confirm|Confirmer|確認
永久删除|永久刪除|Delete permanently|Supprimer définitivement|完全に削除
永久删除这条记录？|永久刪除這筆記錄？|Permanently delete this record?|Supprimer définitivement cet élément ?|この記録を完全に削除しますか？
删除后无法恢复。|刪除後無法復原。|This action cannot be undone.|Cette action est irréversible.|削除すると復元できません。
回收站中没有这条记录|資源回收筒中沒有這筆記錄|Record not found in trash|Élément introuvable dans la corbeille|ごみ箱にこの記録がありません
永久删除失败|永久刪除失敗|Permanent deletion failed|Échec de la suppression définitive|完全な削除に失敗しました
撤销日历订阅？|撤銷行事曆訂閱？|Revoke calendar subscription?|Révoquer l’abonnement au calendrier ?|カレンダーの購読を無効にしますか？
移除这张图片？|移除這張圖片？|Remove this image?|Supprimer cette image ?|この画像を削除しますか？
移除这一行？|移除這一列？|Remove this row?|Supprimer cette ligne ?|この行を削除しますか？
重试|重試|Retry|Réessayer|再試行
日期|日期|Date|Date|日付
标题|標題|Title|Titre|タイトル
内容|內容|Content|Contenu|内容
记录|記錄|Entry|Entrée|記録
编辑|編輯|Edit|Modifier|編集
删除|刪除|Delete|Supprimer|削除
调整卡片顺序|調整卡片順序|Reorder card|Réordonner la carte|カードを並べ替える
拖动排序，也可使用方向键|拖曳排序，也可使用方向鍵|Drag to reorder or use the arrow keys|Faites glisser ou utilisez les touches fléchées|ドラッグまたは矢印キーで並べ替え
恢复|還原|Restore|Restaurer|復元
完成|完成|Done|Terminer|完了
移到回收站？|移到資源回收筒？|Move to trash?|Mettre à la corbeille ?|ごみ箱に移しますか？
记录不可用|記錄無法使用|Entry unavailable|Entrée indisponible|記録を表示できません
暂无记录|暫無記錄|No entries yet|Aucune entrée|記録はまだありません
今日任务|今日任務|Today’s tasks|Tâches du jour|今日のタスク
今日日程|今日行程|Today’s schedule|Agenda du jour|今日の予定
添加日程|新增行程|Add event|Ajouter un événement|予定を追加
添加任务|新增任務|Add task|Ajouter une tâche|タスクを追加
逾期任务|逾期任務|Overdue tasks|Tâches en retard|期限切れのタスク
到期复习|到期複習|Reviews due|Révisions à faire|復習期限
快速记录|快速記錄|Quick capture|Saisie rapide|クイック記録
近 7 天攀岩|近 7 天攀岩|Climbing, last 7 days|Escalade, 7 derniers jours|過去7日間のクライミング
近 7 天学习|近 7 天學習|Study, last 7 days|Étude, 7 derniers jours|過去7日間の学習
日期范围|日期範圍|Date range|Plage de dates|日付範囲
全年总览|全年總覽|Year overview|Vue annuelle|年間カレンダー
年份|年份|Year|Année|年
法定假期|法定假期|Public holiday|Jour férié|祝日
休假方案|休假方案|Leave plan|Projet de congés|休暇計画
日期明细|日期明細|Date details|Détails de la date|日付の詳細
休假方案与日期明细|休假方案與日期明細|Leave plans and date details|Congés et détails des dates|休暇計画と日付の詳細
选择连续日期|選擇連續日期|Select date range|Sélectionner une plage|期間を選択
选择开始日期|選擇開始日期|Select the start date|Choisir la date de début|開始日を選択
选择结束日期|選擇結束日期|Select the end date|Choisir la date de fin|終了日を選択
请检查日期范围|請檢查日期範圍|Check the date range|Vérifiez la plage de dates|日付範囲を確認してください
近3天|近3天|Last 3 days|3 derniers jours|過去3日間
近7天|近7天|Last 7 days|7 derniers jours|過去7日間
近1个月|近1個月|Last month|Dernier mois|過去1か月
自定义范围|自訂範圍|Custom range|Plage personnalisée|カスタム範囲
开始日期|開始日期|Start date|Date de début|開始日
结束日期|結束日期|End date|Date de fin|終了日
查看日程|查看行程|View event|Voir l’événement|予定を表示
加入日程|加入行程|Add to calendar|Ajouter à l’agenda|予定に追加
已加入日程|已加入行程|Added to calendar|Ajouté à l’agenda|予定に追加しました
移到明天|移到明天|Move to tomorrow|Reporter à demain|明日に移す
打卡|打卡|Check in|Valider|チェックイン
已复习|已複習|Reviewed|Révisé|復習済み
转为任务|轉為任務|Turn into task|Transformer en tâche|タスクに変換
写成日记|寫成日記|Write as journal entry|Transformer en entrée de journal|日記にする
关联日记|關聯日記|Linked journal entries|Entrées de journal liées|関連する日記
关联灵感|關聯靈感|Linked ideas|Idées liées|関連するアイデア
记训练|記訓練|Log training|Noter l’entraînement|トレーニングを記録
记学习|記學習|Log study|Noter l’étude|学習を記録
记尝试|記嘗試|Log attempt|Noter un essai|トライを記録
记日记|寫日記|Write journal entry|Écrire dans le journal|日記を書く
查看关联|查看關聯|View links|Voir les liens|関連を表示
关联记录|關聯記錄|Linked entries|Entrées liées|関連する記録
编辑记录|編輯記錄|Edit entry|Modifier l’entrée|記録を編集
添加关联任务|新增關聯任務|Add linked task|Ajouter une tâche liée|関連タスクを追加
暂无关联记录|暫無關聯記錄|No linked entries|Aucune entrée liée|関連する記録はありません
记录可见性|記錄可見性|Entry visibility|Visibilité de l’entrée|記録の公開範囲
仅自己可见|僅自己可見|Only me|Moi uniquement|自分のみ
在公开主页展示|在公開主頁顯示|Show on public profile|Afficher sur le profil public|公開プロフィールに表示
已标记公开|已標記公開|Marked public|Marqué comme public|公開に設定済み
公开后，开启公开主页时，任何访客都能看到这条记录的标题、日期和正文。关联记录、附件和其他字段保持私密。|公開後，啟用公開主頁時，任何訪客都能看到這條記錄的標題、日期與內文。關聯記錄、附件及其他欄位保持私密。|Visitors can see the title, date and content on your public profile. Linked entries, attachments and other fields remain private.|Les visiteurs peuvent voir le titre, la date et le contenu sur votre profil public. Les liens, pièces jointes et autres champs restent privés.|公開プロフィールではタイトル、日付、本文を閲覧できます。関連記録、添付ファイル、他の項目は非公開です。
我的资料|我的資料|My profile|Mon profil|マイプロフィール
昵称|暱稱|Display name|Nom d’affichage|表示名
用户名|使用者名稱|Username|Nom d’utilisateur|ユーザー名
地区（选填）|地區（選填）|Location (optional)|Lieu (facultatif)|地域（任意）
个人简介（选填）|個人簡介（選填）|Bio (optional)|Biographie (facultative)|自己紹介（任意）
头像|頭像|Avatar|Avatar|アバター
顶部壁纸|頂部封面|Cover photo|Image de couverture|カバー画像
上传|上傳|Upload|Téléverser|アップロード
更换|更換|Replace|Remplacer|変更
移除|移除|Remove|Retirer|削除
处理中…|處理中…|Working…|En cours…|処理中…
保存资料|儲存資料|Save profile|Enregistrer le profil|プロフィールを保存
个人资料已保存|個人資料已儲存|Profile saved|Profil enregistré|プロフィールを保存しました
开启公开主页和用户搜索|啟用公開主頁及使用者搜尋|Enable public profile and discovery|Activer le profil public et la recherche|公開プロフィールとユーザー検索を有効にする
查看我的公开主页|查看我的公開主頁|View my public profile|Voir mon profil public|自分の公開プロフィールを表示
查看空间|查看空間|View profile|Voir le profil|プロフィールを表示
搜索用户|搜尋使用者|Find people|Rechercher des personnes|ユーザーを検索
昵称或用户名|暱稱或使用者名稱|Display name or username|Nom d’affichage ou d’utilisateur|表示名またはユーザー名
搜索|搜尋|Search|Rechercher|検索
没有找到公开资料|沒有找到公開資料|No public profiles found|Aucun profil public trouvé|公開プロフィールが見つかりません
此空间未公开或暂时不可访问|此空間未公開或暫時無法存取|This profile is private or unavailable|Ce profil est privé ou indisponible|このプロフィールは非公開または利用できません
公开记录|公開記錄|Public entries|Entrées publiques|公開記録
暂无公开记录|暫無公開記錄|No public entries yet|Aucune entrée publique|公開記録はまだありません
数据与订阅|資料與訂閱|Data and subscriptions|Données et abonnements|データと購読
导入 JSON|匯入 JSON|Import JSON|Importer du JSON|JSON をインポート
导出 JSON|匯出 JSON|Export JSON|Exporter en JSON|JSON をエクスポート
下载 ICS|下載 ICS|Download ICS|Télécharger l’ICS|ICS をダウンロード
回收站|資源回收筒|Trash|Corbeille|ごみ箱
回收站为空|資源回收筒是空的|Trash is empty|La corbeille est vide|ごみ箱は空です
日历订阅链接|行事曆訂閱連結|Calendar subscription link|Lien d’abonnement à l’agenda|カレンダー購読リンク
生成或更新链接|產生或更新連結|Create or update link|Créer ou actualiser le lien|リンクを作成または更新
撤销订阅|撤銷訂閱|Revoke subscription|Révoquer l’abonnement|購読を無効にする
订阅已撤销|訂閱已撤銷|Subscription revoked|Abonnement révoqué|購読を無効にしました
在订阅中显示日程标题|在訂閱中顯示行程標題|Show event titles in the subscription|Afficher les titres dans l’abonnement|購読に予定タイトルを表示
只读订阅只包含标记为允许订阅的日程。|唯讀訂閱只包含標記為允許訂閱的行程。|The read-only feed includes only events marked for subscription.|Le flux en lecture seule ne contient que les événements autorisés.|読み取り専用の購読には許可した予定のみ含まれます。
JSON 导入为新增副本。|JSON 匯入會建立副本。|JSON import creates new copies.|L’import JSON crée des copies.|JSON のインポートでコピーを作成します。
文件附件随服务器备份单独保存。|檔案附件隨伺服器備份另行儲存。|Attachments are stored separately in server backups.|Les pièces jointes sont sauvegardées séparément.|添付ファイルはサーバーのバックアップに別途保存されます。
当前部署未启用通用附件上传。|目前部署未啟用一般附件上傳。|General attachment uploads are disabled on this deployment.|L’envoi de pièces jointes générales est désactivé sur ce déploiement.|この環境では一般添付ファイルのアップロードは無効です。
添加附件|新增附件|Add attachment|Ajouter une pièce jointe|添付ファイルを追加
附件|附件|Attachments|Pièces jointes|添付ファイル
下载附件|下載附件|Download attachment|Télécharger la pièce jointe|添付ファイルをダウンロード
上一张图片|上一張圖片|Previous image|Image précédente|前の画像
下一张图片|下一張圖片|Next image|Image suivante|次の画像
请下载附件查看完整内容。|請下載附件查看完整內容。|Download the attachment to view it in full.|Téléchargez la pièce jointe pour la consulter en entier.|添付ファイルをダウンロードして内容を確認してください。
拍照|拍照|Take photo|Prendre une photo|写真を撮る
手绘线路|手繪路線|Draw a route|Dessiner une voie|ルートを描く
选择照片作为底图|選擇照片作為底圖|Use photo as background|Utiliser une photo en arrière-plan|写真を背景に使う
画笔颜色|畫筆顏色|Pen color|Couleur du trait|ペンの色
线路画布|路線畫布|Route drawing canvas|Zone de dessin de la voie|ルート描画キャンバス
撤销一笔|復原一筆|Undo stroke|Annuler le dernier trait|一筆取り消す
保存线路图|儲存路線圖|Save route sketch|Enregistrer le croquis|ルート図を保存
无法打开这张图片|無法開啟這張圖片|Could not open the image|Impossible d’ouvrir l’image|画像を開けませんでした
无法生成线路图|無法產生路線圖|Could not create the route sketch|Impossible de créer le croquis|ルート図を作成できませんでした
移除这个附件？|移除此附件？|Remove this attachment?|Supprimer cette pièce jointe ?|この添付ファイルを削除しますか？
攀岩附件不能超过 2 MB|攀岩附件不得超過 2 MB|Climbing attachments must be 2 MB or less|Les pièces jointes sont limitées à 2 Mo|添付ファイルは2MB以下にしてください
全部日期|所有日期|All dates|Toutes les dates|すべての日付
查看全部|查看全部|Show all|Tout afficher|すべて表示
全部|全部|All|Tout|すべて
开始学习计时|開始學習計時|Start study timer|Démarrer le minuteur|学習タイマーを開始
结束并填写记录|結束並填寫記錄|Stop and log|Arrêter et enregistrer|終了して記録
取消计时|取消計時|Cancel timer|Annuler le minuteur|タイマーを解除
每周复盘|每週回顧|Weekly review|Bilan hebdomadaire|週次の振り返り
周复盘|週回顧|Weekly review|Bilan hebdomadaire|週次の振り返り
复盘周期|回顧週期|Review period|Période du bilan|振り返り期間
上一周|上一週|Previous week|Semaine précédente|前の週
下一周|下一週|Next week|Semaine suivante|次の週
本周发现|本週發現|This week’s insights|Enseignements de la semaine|今週の気づき
本周总结|本週總結|Weekly summary|Résumé de la semaine|今週のまとめ
本周优点|本週優點|What went well this week|Points forts de la semaine|今週うまくいったこと
本周不足|本週不足|What to improve from this week|Points à améliorer cette semaine|今週の改善点
下周规划|下週規劃|Plan for next week|Plan de la semaine prochaine|来週の計画
本期总结|本期總結|Period summary|Résumé de la période|期間のまとめ
本期优点|本期優點|What went well|Points forts de la période|うまくいったこと
本期不足|本期不足|What to improve|Points à améliorer|改善点
下期规划|下期規劃|Plan for the next period|Plan de la prochaine période|次の期間の計画
未填写|未填寫|Not filled in|Non renseigné|未入力
下周行动|下週行動|Next week’s actions|Actions de la semaine prochaine|来週の行動
本周发现与下周行动|本週發現與下週行動|Insights and next actions|Enseignements et prochaines actions|今週の気づきと来週の行動
编辑复盘|編輯回顧|Edit review|Modifier le bilan|振り返りを編集
写复盘|撰寫回顧|Write review|Rédiger le bilan|振り返りを書く
这一周还没有手写复盘|這一週還沒有手寫回顧|No notes for this week|Aucune note pour cette semaine|今週のメモはまだありません
完成任务|完成任務|Completed tasks|Tâches terminées|完了したタスク
完成目标|完成目標|Completed goals|Objectifs atteints|達成した目標
任务完成|任務完成|Task completion|Tâches terminées|タスク完了
周期概览|週期概覽|Period overview|Aperçu de la période|期間の概要
攀岩训练|攀岩訓練|Climbing sessions|Séances d’escalade|クライミング練習
学习投入|學習投入|Study time|Temps d’étude|学習時間
灵感与日记|靈感與日記|Ideas and journal|Idées et journal|アイデアと日記
近四周训练|近四週訓練|Last four weeks|Quatre dernières semaines|過去4週間の練習
各等级完攀率|各等級完攀率|Send rate by grade|Taux de réussite par cotation|グレード別の完登率
完攀率|完攀率|Send rate|Taux de réussite|完登率
完攀 / 记录线路|完攀 / 記錄路線|Sent / logged|Réussies / consignées|完登 / 記録
完攀 / 线路|完攀 / 路線|Sent / routes|Réussies / voies|完登 / ルート
待攻克线路|待攻克路線|Open projects|Projets en cours|未完登のルート
加入待攻克|加入待攻克|Add to projects|Ajouter aux projets|プロジェクトに追加
当前范围没有标记为待攻克的线路|目前範圍沒有標記為待攻克的路線|No routes marked as projects in this view|Aucune voie marquée comme projet dans cette vue|表示範囲にプロジェクトに追加されたルートはありません
暂无线路尝试|暫無路線嘗試|No attempts yet|Aucun essai|トライ記録はありません
近期没有未完攀的线路|近期沒有未完攀的路線|No open projects in this period|Aucun projet en cours sur cette période|期間内に未完登のルートはありません
攀岩完攀统计|攀岩完攀統計|Climbing statistics|Statistiques d’escalade|クライミング統計
本周期暂无线路记录|本週期暫無路線記錄|No routes in this period|Aucune voie sur cette période|期間内のルート記録はありません
次尝试|次嘗試|attempts|essais|回のトライ
分钟|分鐘|min|min|分
秒|秒|sec|s|秒
次|次|sessions|séances|回
项|項|items|éléments|件
篇|篇|entries|entrées|件
至|至|to|au|〜
日|日|Day|Jour|日
周|週|Week|Semaine|週
月|月|Month|Mois|月
季度|季度|Quarter|Trimestre|四半期
年|年|Year|Année|年
年度|年度|Yearly|Annuel|年次
月度|月度|Monthly|Mensuel|月次
目标|目標|Goal|Objectif|目標
任务|任務|Task|Tâche|タスク
日程|行程|Event|Événement|予定
习惯|習慣|Habit|Habitude|習慣
复盘|回顧|Review|Bilan|振り返り
训练计划|訓練計畫|Training plan|Plan d’entraînement|練習計画
训练日志|訓練日誌|Training log|Journal d’entraînement|練習記録
线路|路線|Route|Voie|ルート
线路尝试|路線嘗試|Route attempt|Essai sur voie|ルートのトライ
心愿单与素材库|心願清單與素材庫|Climbing wishlist & resources|Envies et ressources d’escalade|クライミングのウィッシュリストと資料
岩场|岩場|Crag|Site d’escalade|岩場
区域或岩壁|區域或岩壁|Sector or wall|Secteur ou paroi|エリアまたは岩壁
待研究|待研究|To research|À explorer|調査予定
想去|想去|Want to visit|À visiter|行きたい
已去|已去|Visited|Visité|訪問済み
适合季节|適合季節|Best seasons|Saisons conseillées|適した季節
到达方式|抵達方式|Access|Accès|アクセス
参考链接|參考連結|Reference link|Lien de référence|参考リンク
技能|技能|Skill|Compétence|スキル
学习项目|學習專案|Study project|Projet d’étude|学習プロジェクト
学习资料|學習資料|Learning resource|Ressource d’apprentissage|学習資料
笔记|筆記|Note|Note|ノート
自定义笔记|自訂筆記|Custom notes|Notes personnalisées|カスタムノート
学习记录|學習記錄|Study log|Journal d’étude|学習記録
复习卡|複習卡|Review card|Carte de révision|復習カード
卡片类型|卡片類型|Card type|Type de carte|カードの種類
普通复习卡|一般複習卡|Standard review card|Carte standard|通常の復習カード
单词卡|單字卡|Vocabulary card|Carte de vocabulaire|単語カード
导出 Word|匯出 Word|Export to Word|Exporter vers Word|Word にエクスポート
内容模板|內容範本|Content template|Modèle de contenu|コンテンツテンプレート
单词卡模板|單字卡範本|Vocabulary template|Modèle de vocabulaire|単語カードテンプレート
普通文本|一般文字|Plain text|Texte brut|プレーンテキスト
日语|日語|Japanese|Japonais|日本語
罗马音|羅馬音|Romaji|Rōmaji|ローマ字
意思|意思|Meaning|Signification|意味
添加一行|新增一列|Add row|Ajouter une ligne|行を追加
行数|列數|Rows|Lignes|行数
列数|欄數|Columns|Colonnes|列数
插入表格|插入表格|Insert table|Insérer un tableau|表を挿入
调整表格|調整表格|Resize table|Redimensionner le tableau|表のサイズを変更
删除表格|刪除表格|Delete table|Supprimer le tableau|表を削除
删除这张表格？|刪除這個表格？|Delete this table?|Supprimer ce tableau ?|この表を削除しますか？
缩小表格会移除部分单元格，继续吗？|縮小表格會移除部分儲存格，繼續嗎？|Shrinking the table removes some cells. Continue?|La réduction du tableau supprimera certaines cellules. Continuer ?|表を縮小すると一部のセルが削除されます。続けますか？
正文和表格内容过长|正文和表格內容過長|The text and tables are too long|Le texte et les tableaux sont trop longs|本文と表が長すぎます
移除这一行|移除此列|Remove row|Supprimer cette ligne|この行を削除
灵感|靈感|Idea|Idée|アイデア
日记|日記|Journal|Journal|日記
衣橱单品|衣櫥單品|Wardrobe item|Article de garde-robe|衣類アイテム
穿搭组合|穿搭組合|Outfit|Tenue|コーディネート
穿着记录|穿著記錄|Wear log|Journal des tenues|着用記録
穿搭记录|穿搭記錄|Outfit logs|Tenues consignées|コーデ記録
穿搭|穿搭|Style|Style|コーデ
美妆|美妝|Beauty|Beauté|美容
美妆产品|美妝產品|Beauty product|Produit de beauté|美容アイテム
妆容|妝容|Makeup look|Look maquillage|メイク
美妆使用|美妝使用|Beauty log|Journal beauté|美容使用記録
状态|狀態|Status|Statut|状態
周期|週期|Period|Période|期間
上级目标|上層目標|Parent goal|Objectif parent|上位目標
进度（%）|進度（%）|Progress (%)|Progression (%)|進捗（%）
未填写进度|未填寫進度|No progress entered|Aucune progression renseignée|進捗未入力
按周期筛选目标|按週期篩選目標|Filter goals by period|Filtrer les objectifs par période|期間で目標を絞り込む
全部周期|所有週期|All periods|Toutes les périodes|すべての期間
优先级|優先順序|Priority|Priorité|優先度
预计分钟数|預計分鐘數|Estimated minutes|Durée estimée (min)|予定時間（分）
关联目标|關聯目標|Linked goals|Objectifs liés|関連目標
顺延次数|順延次數|Times postponed|Nombre de reports|延期回数
全天|全天|All day|Toute la journée|終日
开始|開始|Start|Début|開始
结束|結束|End|Fin|終了
重复|重複|Repeat|Répétition|繰り返し
允许订阅|允許訂閱|Include in subscription|Inclure dans l’abonnement|購読に含める
来源任务|來源任務|Source task|Tâche source|元のタスク
来源日程|來源行程|Source event|Événement source|元の予定
频率|頻率|Frequency|Fréquence|頻度
目标次数|目標次數|Target count|Nombre cible|目標回数
完成次数|完成次數|Completed count|Nombre effectué|完了回数
下一步|下一步|Next step|Prochaine étape|次のステップ
专项|專項|Focus|Axe de travail|重点項目
计划分钟数|計畫分鐘數|Planned minutes|Durée prévue (min)|予定時間（分）
岩馆或地点|岩館或地點|Gym or location|Salle ou lieu|ジムまたは場所
项目|項目|Discipline|Discipline|種目
实际分钟数|實際分鐘數|Actual minutes|Durée réelle (min)|実績時間（分）
主观强度（RPE）|主觀強度（RPE）|Perceived effort (RPE)|Effort perçu (RPE)|主観的運動強度（RPE）
身体反馈|身體回饋|Physical feedback|Ressenti physique|体の状態
等级（V4 / 5.11a）|等級（V4 / 5.11a）|Grade (V4 / 5.11a)|Cotation (V4 / 5.11a)|グレード（V4 / 5.11a）
等级|等級|Grade|Cotation|グレード
尝试次数|嘗試次數|Number of attempts|Nombre d’essais|トライ回数
结果|結果|Result|Résultat|結果
阶段|階段|Stage|Étape|段階
前置技能|先備技能|Prerequisite skill|Compétence préalable|前提スキル
掌握标准|掌握標準|Mastery criteria|Critères de maîtrise|習得基準
预期产出|預期產出|Expected outcome|Résultat attendu|期待する成果
截止日|截止日|Due date|Date limite|期限
资料类型|資料類型|Resource type|Type de ressource|資料の種類
链接|連結|Link|Lien|リンク
相关项目|相關專案|Related project|Projet associé|関連プロジェクト
学习分钟数|學習分鐘數|Study minutes|Minutes d’étude|学習時間（分）
答案|答案|Answer|Réponse|答え
下次复习日期|下次複習日期|Next review date|Prochaine révision|次の復習日
来源|來源|Source|Source|出典
心情|心情|Mood|Humeur|気分
地点|地點|Place|Lieu|場所
品类|品類|Category|Catégorie|カテゴリ
例如：攀岩、日语学习|例如：攀岩、日語學習|e.g. climbing or Japanese study|p. ex. escalade ou étude du japonais|例：クライミング、日本語学習
未分类|未分類|Uncategorized|Sans catégorie|未分類
颜色|顏色|Color|Couleur|色
查看训练日志|查看訓練日誌|View training logs|Voir les journaux d’entraînement|トレーニングログを見る
未填写日期|未填寫日期|No date|Sans date|日付なし
未关联训练场次|未關聯訓練場次|No linked training session|Aucune séance associée|セッション未設定
记线路|記路線|Log route|Noter une voie|ルートを記録
待补录结果|待補錄結果|Result pending|Résultat à renseigner|結果未入力
加粗|粗體|Bold|Gras|太字
斜体|斜體|Italic|Italique|斜体
高亮颜色|醒目提示色彩|Highlight color|Couleur du surlignage|ハイライトの色
应用高亮|套用醒目提示|Apply highlight|Appliquer le surlignage|ハイライトを適用
清除格式|清除格式|Clear formatting|Effacer la mise en forme|書式をクリア
格式预览|格式預覽|Formatting preview|Aperçu de la mise en forme|書式のプレビュー
请先选中文字。|請先選取文字。|Select some text first.|Sélectionnez d’abord du texte.|先にテキストを選択してください。
内容太长，请缩短文字或减少格式。|內容太長，請縮短文字或減少格式。|Shorten the text or reduce its formatting.|Raccourcissez le texte ou réduisez la mise en forme.|テキストを短くするか、書式を減らしてください。
季节|季節|Season|Saison|季節
价格（元）|價格（元）|Price (CNY)|Prix (CNY)|価格（元）
单品|單品|Items|Articles|アイテム
场景|情境|Occasion|Occasion|場面
关联妆容|關聯妝容|Linked makeup look|Look maquillage lié|関連メイク
评分|評分|Rating|Note|評価
色号|色號|Shade|Teinte|色番号
开封日|開封日|Opened on|Date d’ouverture|開封日
到期日|到期日|Expires on|Date d’expiration|使用期限
使用产品|使用產品|Products used|Produits utilisés|使用した製品
产品或妆容|產品或妝容|Product or makeup look|Produit ou look maquillage|製品またはメイク
否|否|No|Non|いいえ
是|是|Yes|Oui|はい
待开始|待開始|To do|À faire|未着手
进行中|進行中|In progress|En cours|進行中
已完成|已完成|Completed|Terminé|完了
暂停|暫停|Paused|En pause|一時停止
一般|一般|Normal|Normale|通常
重要|重要|Important|Importante|重要
紧急|緊急|Urgent|Urgente|緊急
不重复|不重複|Does not repeat|Sans répétition|繰り返さない
每日|每日|Daily|Chaque jour|毎日
每周|每週|Weekly|Chaque semaine|毎週
每月|每月|Monthly|Chaque mois|毎月
攀爬|攀爬|Climbing|Escalade|クライミング
指力|指力|Finger strength|Force des doigts|指の筋力
拉力|拉力|Pull strength|Force de traction|引く力
核心|核心|Core|Gainage|体幹
灵活性|靈活性|Mobility|Mobilité|柔軟性
抱石|抱石|Bouldering|Bloc|ボルダリング
难度|難度|Route climbing|Escalade de voie|ルートクライミング
首攀|首攀|First try|Premier essai|一撃
完攀|完攀|Sent|Réussie|完登
未完成|未完成|Unfinished|Non terminée|未完登
未开始|未開始|Not started|Non commencé|未開始
学习中|學習中|Learning|En apprentissage|学習中
练习中|練習中|Practicing|En pratique|練習中
已掌握|已掌握|Mastered|Maîtrisé|習得済み
待复习|待複習|Review due|À réviser|要復習
书|書|Book|Livre|本
课程|課程|Course|Cours|講座
文章|文章|Article|Article|記事
视频|影片|Video|Vidéo|動画
开心|開心|Happy|Heureux|うれしい
平静|平靜|Calm|Calme|穏やか
疲惫|疲憊|Tired|Fatigué|疲れた
低落|低落|Low|Moral bas|落ち込んでいる
在用|使用中|In use|En usage|使用中
待清洗|待清洗|Needs washing|À laver|洗濯待ち
收纳|收納|Stored|Rangé|収納済み
闲置|閒置|Unused|Inutilisé|未使用
淘汰|淘汰|Retired|Retiré|処分済み
护肤|護膚|Skincare|Soin de la peau|スキンケア
底妆|底妝|Base makeup|Maquillage du teint|ベースメイク
唇妆|唇妝|Lip makeup|Maquillage des lèvres|リップメイク
眼妆|眼妝|Eye makeup|Maquillage des yeux|アイメイク
其他|其他|Other|Autre|その他
该时区下的日期或时间无效|此時區下的日期或時間無效|This date or time is invalid in the selected time zone|Cette date ou heure est invalide dans le fuseau sélectionné|選択したタイムゾーンでは無効な日時です
操作失败，请重试|操作失敗，請重試|Something went wrong. Try again.|Une erreur est survenue. Réessayez.|操作に失敗しました。再試行してください。
读取偏好设置失败|讀取偏好設定失敗|Could not load preferences|Impossible de charger les préférences|設定を読み込めませんでした
保存偏好设置失败|儲存偏好設定失敗|Could not save preferences|Impossible d’enregistrer les préférences|設定を保存できませんでした
邮箱或密码错误|電子郵件或密碼錯誤|Incorrect email or password|E-mail ou mot de passe incorrect|メールアドレスまたはパスワードが違います
邮箱已注册|電子郵件已註冊|This email is already registered|Cet e-mail est déjà enregistré|このメールアドレスは登録済みです
请先登录|請先登入|Please sign in|Veuillez vous connecter|ログインしてください
`;

const messages = new Map(rows.trim().split("\n").map(line => {
  const [key, traditional, english, french, japanese] = line.split("|");
  return [key, {"zh-TW": traditional, en: english, fr: french, ja: japanese}] as const;
}));

export function translate(language: string, value: string) {
  if (language === "zh-CN") return value;
  return messages.get(value)?.[language as "zh-TW" | "en" | "fr" | "ja"] || value;
}
