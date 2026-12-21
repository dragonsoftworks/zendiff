<#-- invoice layout -->
<html>
<body>
  <h1>Invoice ${number}</h1>
  <table>
  <#list lines as line>
    <tr><td>${line.description}</td><td>${line.amount}</td></tr>
  </#list>
  </table>
</body>
</html>
